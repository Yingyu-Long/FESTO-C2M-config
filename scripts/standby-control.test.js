import assert from "node:assert/strict";
import test from "node:test";
import { defaultConfig } from "../server/config.js";
import { DeviceService } from "../server/device.js";

const AUTO = 0x22;
const HOLD = 0x38;
const UNRELATED = 0x9400; // Consumption run and unrelated upper control bits.
const SAVED_USER_PRESSURE = 5500;

// Models process data and output echoes only; no socket or device is involved.
// Reset timer bit 2 deliberately has no effect: restarting must pass through
// USER state with both automatic bits clear, including on devices configured
// to ignore the external timer-reset input.
class FakeTransport {
  constructor(config, word = UNRELATED | AUTO) {
    this.config = config;
    this.outputs = [word, 10000, SAVED_USER_PRESSURE];
    this.inputs = [10, 0, 6000, 0, 10000, 123, 0];
    this.writes = [];
    this.reads = [];
    this.events = [];
    this.rejectOffset = null;
    this.confirmUserState = true;
    this.userStateCode = 4;
    this.userStatusDelayReads = 0;
    this.pendingUserReads = 0;
    this.confirmAutoState = true;
    this.autoStatusDelayReads = 0;
    this.pendingAutoReads = 0;
    this.appliedPressures = [];
    this.closed = false;
    this.diagnostic = { 8: 0, 17: 1, 19: 40, 21: 6000, 23: 3000 };
    this.diagnosticInputWords = [0, 0];
    this.setStatus(8, 1);
  }

  setStatus(stateCode, timerState, flow = this.inputs[0]) {
    this.inputs[0] = flow;
    this.inputs[3] = 0x1000 | (stateCode << 8) | (timerState << 4);
  }

  applyUserState() {
    this.setStatus(this.userStateCode, 0);
    this.inputs[2] = this.outputs[2];
    this.appliedPressures.push(this.inputs[2]);
  }

  applyAutoState() {
    this.setStatus(8, 0);
    this.inputs[2] = 6000;
    this.appliedPressures.push(this.inputs[2]);
  }

  async read(address, count) {
    this.reads.push({ address, count });
    if (address === this.config.outputEchoBase) {
      this.events.push({ type: "read", address, words: this.outputs.slice(0, count) });
      return this.outputs.slice(0, count);
    }
    if (this.config.diagnosticInput !== null && address === this.config.diagnosticInput) {
      const words = this.diagnosticInputWords.slice(0, count);
      this.events.push({ type: "read", address, words });
      return words;
    }
    const offset = address - this.config.inputBase;
    assert.ok(offset >= 0 && offset + count <= this.inputs.length);
    if (offset === 0 && this.pendingUserReads > 0 && --this.pendingUserReads === 0)
      this.applyUserState();
    if (offset === 0 && this.pendingAutoReads > 0 && --this.pendingAutoReads === 0)
      this.applyAutoState();
    const words = this.inputs.slice(offset, offset + count);
    this.events.push({ type: "read", address, words });
    return words;
  }

  async write(address, words) {
    if (this.config.diagnosticOutput !== null && address === this.config.diagnosticOutput) {
      const [command, value] = words;
      this.writes.push({ offset: "diagnostic", words: [...words] });
      if (!(command & 0x8000)) {
        this.diagnosticInputWords = [0, 0];
      } else {
        const offset = (command & 0x1fff) - 4828;
        if (command & 0x2000) this.diagnostic[offset] = value;
        this.diagnosticInputWords = [0x8000, this.diagnostic[offset] ?? 0];
      }
      return;
    }
    const offset = address - this.config.outputBase;
    assert.ok(offset >= 0 && offset + words.length <= this.outputs.length);
    this.writes.push({ offset, words: [...words] });
    this.events.push({ type: "write", offset, words: [...words] });
    if (offset === this.rejectOffset) return;
    this.outputs.splice(offset, words.length, ...words);
    if (offset === 2 && [0, 4].includes((this.inputs[3] >>> 8) & 15)) {
      this.inputs[2] = this.outputs[2];
      this.appliedPressures.push(this.inputs[2]);
    }
    if (offset === 0) {
      const word = this.outputs[0];
      if (!(word & 0x02)) {
        this.pendingAutoReads = 0;
        if (this.confirmUserState) {
          if (this.userStatusDelayReads > 0)
            this.pendingUserReads = this.userStatusDelayReads;
          else this.applyUserState();
        }
      } else {
        this.pendingUserReads = 0;
        if (this.confirmAutoState) {
          if (this.autoStatusDelayReads > 0)
            this.pendingAutoReads = this.autoStatusDelayReads;
          else this.applyAutoState();
        }
      }
    }
  }

  close() {
    this.closed = true;
  }
}

function fixture(t, { config: overrides, word, parameters = {} } = {}) {
  let now = 1700000000000;
  t.mock.method(Date, "now", () => now);
  const config = {
    ...defaultConfig,
    mappingConfirmed: true,
    writesEnabled: true,
    inputBase: 100,
    outputBase: 200,
    outputEchoBase: 300,
    ...overrides,
  };
  const transport = new FakeTransport(config, word);
  const service = new DeviceService(config, transport);
  service.state.status = "connected";
  service.state.connection = {
    host: "fake-device", port: 502, unit: 1, poll: 1000,
  };
  service.state.parameters = parameters === null ? null : {
    threshold: 40,
    delay: 1,
    normal: 6,
    standby: 3,
    userPressure: 5.5,
    price: 0.12,
    leakLimit: 0.1,
    ...parameters,
  };
  return {
    service,
    transport,
    elapse(milliseconds) { now += milliseconds; },
    async advance(milliseconds) {
      // Preserve normal polling continuity while advancing the backend clock.
      while (milliseconds > 0) {
        const step = Math.min(milliseconds, 1000);
        now += step;
        milliseconds -= step;
        await service.poll();
      }
    },
  };
}

async function enterHold(t, options) {
  const f = fixture(t, options);
  await f.service.poll();
  f.transport.setStatus(8, 2);
  await f.service.poll();
  assert.equal(f.service.state.controls.standbyHeld, true);
  return f;
}

test("backend countdown alone holds standby at zero and preserves other outputs", async (t) => {
  const { service, transport, advance } = fixture(t);
  await service.poll();
  const startedAt = service.state.telemetry.timerStartedAt;
  await advance(59000);
  assert.deepEqual(transport.writes, []);
  assert.equal(service.state.telemetry.timerStartedAt, startedAt);
  await advance(1000);
  assert.deepEqual(transport.writes, [
    { offset: 2, words: [3000] },
    { offset: 0, words: [UNRELATED | HOLD] },
  ]);
  assert.deepEqual(transport.outputs, [UNRELATED | HOLD, 10000, 3000]);
  assert.equal(service.state.controls.mode, "auto");
  assert.equal(service.state.controls.standbyHeld, true);
});

test("native timer UP enters standby before the estimated deadline", async (t) => {
  const { service, transport } = fixture(t);
  await service.poll();
  transport.setStatus(8, 2);
  await service.poll();
  assert.equal(transport.outputs[0], UNRELATED | HOLD);
  assert.equal(transport.outputs[2], 3000);
  assert.equal(service.state.controls.standbyHeld, true);
});

test("physical timer reset at the countdown deadline cannot cancel standby", async (t) => {
  const { service, transport, advance } = fixture(t);
  await service.poll();
  await advance(59000);
  transport.setStatus(8, 0, 200);
  await advance(1000);
  assert.equal(transport.outputs[0], UNRELATED | HOLD);
  assert.equal(transport.outputs[2], 3000);
  assert.equal(service.state.controls.standbyHeld, true);
});

test("zero-minute delay enters standby on the first running-timer poll", async (t) => {
  const { service, transport } = fixture(t, { parameters: { delay: 0 } });
  await service.poll();
  assert.equal(transport.outputs[0], UNRELATED | HOLD);
  assert.equal(service.state.controls.standbyHeld, true);
});

test("standby remains latched across rising flow and physical timer resets", async (t) => {
  const { service, transport, advance } = await enterHold(t);
  const writes = structuredClone(transport.writes);
  transport.setStatus(4, 0, 200);
  await advance(61000);
  transport.setStatus(4, 1, 400);
  await advance(61000);
  assert.deepEqual(transport.writes, writes);
  assert.equal(service.state.controls.mode, "auto");
  assert.equal(service.state.controls.standbyHeld, true);
  assert.equal(transport.outputs[2], 3000);
});

test("selecting automatic mode again cannot release held standby", async (t) => {
  const { service, transport } = await enterHold(t);
  const writes = structuredClone(transport.writes);
  const result = await service.control({ action: "mode", value: "auto" });
  assert.deepEqual(transport.writes, writes);
  assert.equal(result.controls.mode, "auto");
  assert.equal(result.controls.standbyHeld, true);
});

test("restart leaves USER + RES before re-enabling automatic working pressure", async (t) => {
  const { service, transport } = await enterHold(t);
  transport.writes.length = 0;
  transport.reads.length = 0;
  transport.events.length = 0;
  transport.setStatus(12, 2);
  transport.userStatusDelayReads = 2;
  const result = await service.control({ action: "reset-timer" });
  const controlWrites = transport.writes.filter(({ offset }) => offset === 0);
  assert.ok(controlWrites.length >= 2);
  assert.equal(controlWrites[0].words[0] & 0x26, 0);
  assert.equal(controlWrites.at(-1).words[0] & 0x27, AUTO);
  for (const { words } of controlWrites)
    assert.equal(words[0] & ~0x3f, UNRELATED);
  assert.ok(transport.reads.some(({ address }) => address === 100));
  const clearedIndex = transport.events.findIndex((event) =>
    event.type === "write" && event.offset === 0 && !(event.words[0] & AUTO));
  const autoIndex = transport.events.findIndex((event) =>
    event.type === "write" && event.offset === 0 && (event.words[0] & 0x02));
  const resetObservation = transport.events.findIndex((event, index) =>
    index > clearedIndex && event.type === "read" && event.address === 100 &&
    ((event.words[3] >>> 8) & 15) === 4 && ((event.words[3] >>> 4) & 3) === 0);
  assert.ok(clearedIndex >= 0 && resetObservation > clearedIndex && autoIndex > resetObservation);
  assert.equal(transport.outputs[2], SAVED_USER_PRESSURE);
  assert.equal(result.controls.mode, "auto");
  assert.equal(result.controls.standbyHeld, false);
  assert.equal(result.telemetry.phase, "NORMAL");
  assert.equal(result.telemetry.pressure, 6);
  assert.equal(result.telemetry.timerState, 0);
});

test("restart accepts confirmed USER_RISE with timer RES", async (t) => {
  const { service, transport } = await enterHold(t);
  transport.userStateCode = 0;
  const result = await service.control({ action: "reset-timer" });
  assert.equal(result.controls.standbyHeld, false);
  assert.equal(result.telemetry.pressure, 6);
  assert.equal(transport.outputs[0] & AUTO, AUTO);
});

test("restart timeout restores the standby marker when USER + RES is not confirmed", async (t) => {
  const { service, transport } = await enterHold(t, { config: { timeout: 0 } });
  transport.writes.length = 0;
  transport.confirmUserState = false;
  transport.setStatus(12, 2);
  await assert.rejects(service.control({ action: "reset-timer" }), {
    code: "TIMER_RESET_TIMEOUT",
  });
  assert.equal(transport.outputs[0], UNRELATED | HOLD);
  assert.equal(transport.outputs[2], 3000);
  assert.ok(transport.writes.every(({ offset, words }) =>
    offset !== 0 || !(words[0] & 0x02)));
  assert.equal(service.state.status, "error");
});

test("restarting active automatic control keeps working pressure during the USER transition", async (t) => {
  const { service, transport } = fixture(t);
  await service.poll();
  transport.autoStatusDelayReads = 2;
  const result = await service.control({ action: "reset-timer" });
  assert.ok(transport.appliedPressures.length > 0);
  assert.ok(transport.appliedPressures.every((pressure) => pressure === 6000));
  assert.equal(transport.outputs[2], SAVED_USER_PRESSURE);
  assert.equal(result.telemetry.pressure, 6);
});

test("manual draft is restored only after actual AUTO feedback following standby", async (t) => {
  const { service, transport } = await enterHold(t);
  transport.events.length = 0;
  transport.appliedPressures.length = 0;
  transport.autoStatusDelayReads = 2;
  await service.control({ action: "reset-timer" });
  const autoWriteIndex = transport.events.findIndex((event) =>
    event.type === "write" && event.offset === 0 && (event.words[0] & 0x02));
  const autoObservation = transport.events.findIndex((event, index) =>
    index > autoWriteIndex && event.type === "read" && event.address === 100 &&
    ((event.words[3] >>> 8) & 15) === 8);
  const restoreIndex = transport.events.findIndex((event) =>
    event.type === "write" && event.offset === 2 && event.words[0] === SAVED_USER_PRESSURE);
  assert.ok(autoWriteIndex >= 0 && autoObservation > autoWriteIndex && restoreIndex > autoObservation);
  assert.equal(transport.events[autoWriteIndex].words[0] & 0x20, 0);
  const enableIndex = transport.events.findIndex((event, index) =>
    index > autoWriteIndex && event.type === "write" && event.offset === 0 &&
    (event.words[0] & AUTO) === AUTO);
  assert.ok(enableIndex > restoreIndex);
  assert.ok(transport.appliedPressures.every((pressure) => [3000, 6000].includes(pressure)));
  assert.equal(transport.outputs[2], SAVED_USER_PRESSURE);
});

test("missing AUTO input confirmation restores standby without applying the manual draft", async (t) => {
  const { service, transport } = await enterHold(t, { config: { timeout: 0 } });
  transport.writes.length = 0;
  transport.appliedPressures.length = 0;
  transport.confirmAutoState = false;
  await assert.rejects(service.control({ action: "reset-timer" }), {
    code: "TIMER_RESET_TIMEOUT",
  });
  assert.equal(transport.outputs[0], UNRELATED | HOLD);
  assert.equal(transport.outputs[2], 3000);
  assert.ok(transport.appliedPressures.every((pressure) => pressure === 3000));
  assert.ok(transport.writes.every(({ offset }) => offset !== 2));
  assert.equal(service.state.status, "error");
});

for (const stateCode of [11, 12]) {
  test(`restart rejects AUTO state ${stateCode} as working-pressure confirmation`, async (t) => {
    const { service, transport } = await enterHold(t, { config: { timeout: 0 } });
    transport.writes.length = 0;
    t.mock.method(transport, "applyAutoState", () => {
      transport.setStatus(stateCode, 2);
      transport.inputs[2] = 3000;
    });
    await assert.rejects(service.control({ action: "reset-timer" }), {
      code: "TIMER_RESET_TIMEOUT",
    });
    assert.equal(transport.outputs[0], UNRELATED | HOLD);
    assert.equal(transport.outputs[2], 3000);
    assert.ok(transport.writes.every(({ offset }) => offset !== 2));
    assert.equal(service.state.status, "error");
  });
}

test("restart requires open-valve feedback before confirming working pressure", async (t) => {
  const { service, transport } = await enterHold(t, { config: { timeout: 0 } });
  transport.writes.length = 0;
  t.mock.method(transport, "applyAutoState", () => {
    transport.setStatus(8, 0);
    transport.inputs[3] |= 1;
  });
  await assert.rejects(service.control({ action: "reset-timer" }), {
    code: "TIMER_RESET_TIMEOUT",
  });
  assert.equal(transport.outputs[0], UNRELATED | HOLD);
  assert.equal(transport.outputs[2], 3000);
  assert.ok(transport.writes.every(({ offset }) => offset !== 2));
});

test("zero-delay restart confirms working pressure before the next immediate standby", async (t) => {
  const { service, transport } = await enterHold(t, { parameters: { delay: 0 } });
  transport.events.length = 0;
  t.mock.method(transport, "applyAutoState", () => {
    const enabled = !!(transport.outputs[0] & 0x20);
    transport.setStatus(enabled ? 12 : 10, 2);
    transport.inputs[2] = enabled ? 3000 : 6000;
  });
  const result = await service.control({ action: "reset-timer" });
  const workingObservation = transport.events.findIndex((event) =>
    event.type === "read" && event.address === 100 &&
    ((event.words[3] >>> 8) & 15) === 10 && event.words[2] === 6000);
  const enableIndex = transport.events.findIndex((event) =>
    event.type === "write" && event.offset === 0 && (event.words[0] & AUTO) === AUTO);
  assert.ok(workingObservation >= 0 && enableIndex > workingObservation);
  assert.equal(result.controls.standbyHeld, true);
  assert.equal(transport.outputs[2], 3000);
  assert.equal(service.manualPressureRaw, SAVED_USER_PRESSURE);
});

test("backend wakes at the deadline even when the configured polling interval is longer", async (t) => {
  const { service, transport, advance, elapse } = fixture(t);
  service.state.connection.poll = 60000;
  await service.poll();
  await advance(59000);
  const scheduled = [];
  t.mock.method(globalThis, "setTimeout", (callback, milliseconds) => {
    scheduled.push({ callback, milliseconds });
    return { unref() {} };
  });
  service.schedule();
  assert.equal(scheduled[0].milliseconds, 1000);
  elapse(1000);
  scheduled[0].callback();
  await service.queue;
  assert.equal(transport.outputs[0], UNRELATED | HOLD);
  assert.equal(service.state.controls.standbyHeld, true);
  service.stopPolling();
});

test("restart also resets a running automatic cycle without relying on reset bit 2", async (t) => {
  const { service, transport, advance } = fixture(t);
  await service.poll();
  await advance(59000);
  const oldStart = service.state.telemetry.timerStartedAt;
  await service.control({ action: "reset-timer" });
  assert.equal(service.state.telemetry.timerState, 0);
  transport.setStatus(8, 1);
  await advance(1000);
  assert.ok(service.state.telemetry.timerStartedAt > oldStart);
  assert.equal(service.state.controls.standbyHeld, false);
  await advance(59000);
  assert.equal(service.state.controls.standbyHeld, false);
  await advance(1000);
  assert.equal(service.state.controls.standbyHeld, true);
});

test("switching to user mode restores the saved manual pressure and clears the latch", async (t) => {
  const { service, transport } = await enterHold(t);
  const result = await service.control({ action: "mode", value: "user" });
  assert.equal(transport.outputs[0] & AUTO, 0);
  assert.equal(transport.outputs[0] & ~0x3f, UNRELATED);
  assert.equal(transport.outputs[2], SAVED_USER_PRESSURE);
  assert.equal(result.controls.mode, "user");
  assert.equal(result.controls.standbyHeld, false);
});

test("an existing output hold marker survives a new service instance", async (t) => {
  const { service, transport } = fixture(t, { word: UNRELATED | HOLD });
  transport.outputs[2] = 3000;
  transport.setStatus(4, 0, 200);
  await service.poll();
  assert.equal(service.state.controls.mode, "auto");
  assert.equal(service.state.controls.standbyHeld, true);
  assert.deepEqual(transport.writes, []);
});

test("a manual output with a different pressure is not mistaken for held standby", async (t) => {
  const { service, transport } = fixture(t, { word: UNRELATED | HOLD });
  transport.setStatus(4, 0);
  await service.poll();
  assert.equal(service.state.controls.mode, "user");
  assert.equal(service.state.controls.standbyHeld, false);
  assert.deepEqual(transport.writes, []);
});

for (const [name, options] of [
  ["writes are disabled", { config: { writesEnabled: false } }],
  ["the device is in user mode", { word: UNRELATED }],
  ["parameters have not been read", { parameters: null }],
]) {
  test(`timer expiry never writes when ${name}`, async (t) => {
    const { service, transport } = fixture(t, options);
    transport.setStatus(8, 2);
    await service.poll();
    assert.deepEqual(transport.writes, []);
  });
}

test("standby pressure echo failure prevents the mode change", async (t) => {
  const { service, transport } = fixture(t, { config: { timeout: 0 } });
  transport.rejectOffset = 2;
  transport.setStatus(8, 2);
  await assert.rejects(service.poll(), { code: "FEEDBACK_MISMATCH" });
  assert.deepEqual(transport.writes, [{ offset: 2, words: [3000] }]);
  assert.equal(transport.outputs[0], UNRELATED | AUTO);
  assert.notEqual(service.state.controls.standbyHeld, true);
});

test("hold command echo failure is surfaced without claiming standby was held", async (t) => {
  const { service, transport } = fixture(t, { config: { timeout: 0 } });
  transport.rejectOffset = 0;
  transport.setStatus(8, 2);
  await assert.rejects(service.poll(), { code: "FEEDBACK_MISMATCH" });
  assert.equal(transport.outputs[0], UNRELATED | AUTO);
  assert.notEqual(service.state.controls.standbyHeld, true);
});

test("applying parameters is rejected in automatic mode and during held standby", async (t) => {
  const autoFixture = fixture(t, {
    config: { diagnosticInput: 400, diagnosticOutput: 500 },
  });
  await autoFixture.service.poll();
  await assert.rejects(
    autoFixture.service.applyParameters({
      threshold: 75,
      delay: 5,
      normal: 6.5,
      standby: 3.5,
      userPressure: 5.5,
      price: 0.2,
      leakLimit: 0.25,
    }),
    { code: "AUTO_MODE", status: 409 },
  );
  assert.equal(autoFixture.transport.diagnostic[19], 40);

  const heldFixture = await enterHold(t, {
    config: { diagnosticInput: 400, diagnosticOutput: 500 },
  });
  await assert.rejects(
    heldFixture.service.applyParameters({
      threshold: 40,
      delay: 1,
      normal: 6,
      standby: 3.5,
      userPressure: 5.5,
      price: 0.12,
      leakLimit: 0.1,
    }),
    { code: "AUTO_MODE", status: 409 },
  );
  assert.equal(heldFixture.transport.outputs[2], 3000);
});

test("applying parameters in user mode updates device registers and clears autoEnable", async (t) => {
  const { service, transport } = fixture(t, {
    word: UNRELATED | 0x20, // Am.0.5 (autoEnable) asserted while Am.0.1=0
    config: { diagnosticInput: 400, diagnosticOutput: 500 },
  });
  transport.setStatus(4, 0);
  await service.poll();
  const result = await service.applyParameters({
    threshold: 75,
    delay: 5,
    normal: 6.5,
    standby: 3.5,
    userPressure: 5.2,
    price: 0.2,
    leakLimit: 0.25,
  });
  assert.equal(result.controls.mode, "user");
  assert.equal(transport.outputs[0] & (0x02 | 0x20), 0);
  assert.equal(transport.outputs[0] & 0x18, 0x18);
  assert.equal(transport.outputs[2], 5200);
  assert.equal(transport.diagnostic[19], 75);
  assert.equal(transport.diagnostic[17], 5);
  assert.equal(transport.diagnostic[21], 6500);
  assert.equal(transport.diagnostic[23], 3500);
  assert.deepEqual(result.parameters, {
    threshold: 75,
    delay: 5,
    normal: 6.5,
    standby: 3.5,
    userPressure: 5.2,
    price: 0.2,
    leakLimit: 0.25,
  });
});
