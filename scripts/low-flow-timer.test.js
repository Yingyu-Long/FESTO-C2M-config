import test from "node:test";
import assert from "node:assert/strict";
import { DeviceService } from "../server/device.js";
import { defaultConfig } from "../server/config.js";
import { remainingLowFlowSeconds } from "../src/app/dashboard/lowFlowTimer.ts";

function pollingDevice(t) {
  let now = 1_000_000;
  let timerState = 0;
  t.mock.method(Date, "now", () => now);
  const service = new DeviceService(
    { ...defaultConfig, inputBase: 0, outputEchoBase: 100, mappingConfirmed: true },
    {
      async read(address) {
        if (address === 100) return [2 | 32, 10000, 6000];
        assert.equal(address, 0);
        return [0, 0, 6000, (9 << 8) | (timerState << 4), 10000, 0, 0];
      },
      async write() { assert.fail("Observing the timer must not write to the device"); },
    },
  );
  return {
    service,
    async poll(state, elapsed = 1000) {
      timerState = state;
      now += elapsed;
      await service.poll();
      return service.snapshot().telemetry;
    },
  };
}

test("ten minutes remains 9:50 after ten seconds, not zero", () => {
  assert.equal(remainingLowFlowSeconds(10, 1_000_000, 1_010_000), 590);
  assert.equal(remainingLowFlowSeconds(1, 1_000_000, 1_059_001), 1);
});

test("joining an active timer counts down an explicitly marked upper bound", async (t) => {
  const device = pollingDevice(t);
  const first = await device.poll(1);
  const telemetry = await device.poll(1);
  assert.equal(telemetry.timerStartedAt, first.timestamp);
  assert.equal(telemetry.timerStartEstimated, true);
  assert.equal(remainingLowFlowSeconds(10, telemetry.timerStartedAt, telemetry.timestamp), 599);
});

test("polling retains the observed start across status reads and a device reset restarts it", async (t) => {
  const device = pollingDevice(t);
  await device.poll(0);
  const started = await device.poll(1);
  const running = await device.poll(1);
  assert.equal(running.timerStartedAt, started.timestamp);
  assert.equal(running.timerStartEstimated, false);
  assert.equal(remainingLowFlowSeconds(10, running.timerStartedAt, running.timestamp), 599);
  assert.equal(device.service.snapshot().telemetry.timerStartedAt, started.timestamp);
  assert.equal((await device.poll(2)).timerStartedAt, null);
  await device.poll(0);
  const restarted = await device.poll(1);
  assert.equal(restarted.timerStartedAt, restarted.timestamp);
  assert.notEqual(restarted.timerStartedAt, started.timerStartedAt);
});

test("a polling gap switches to an upper bound until an observed reset", async (t) => {
  const device = pollingDevice(t);
  await device.poll(0);
  await device.poll(1);
  const resumed = await device.poll(1, 4000);
  assert.equal(resumed.timerStartedAt, resumed.timestamp);
  assert.equal(resumed.timerStartEstimated, true);
  assert.equal((await device.poll(1)).timerStartedAt, resumed.timestamp);
  await device.poll(0);
  assert.equal((await device.poll(1)).timerStartEstimated, false);
});

test("an exhausted estimate never changes the device's running state", async (t) => {
  const device = pollingDevice(t);
  await device.poll(0);
  await device.poll(1);
  let telemetry;
  for (let seconds = 0; seconds < 65; seconds++) telemetry = await device.poll(1);
  assert.equal(remainingLowFlowSeconds(1, telemetry.timerStartedAt, telemetry.timestamp), 0);
  assert.equal(telemetry.timerState, 1);
  assert.equal((await device.poll(2)).timerState, 2);
});

function connectedFixture() {
  const config = { ...defaultConfig, mappingConfirmed: true, writesEnabled: true,
    inputBase: 100, outputBase: 200, outputEchoBase: 300,
    diagnosticInput: 400, diagnosticOutput: 500, pulseMs: 1 };
  let control = 34;
  let diagnostic = [0, 0];
  const writes = [];
  const client = {
    close() {},
    async connect() {},
    async readDeviceIdentification() { return { productCode: 'CPX-FB36' }; },
    async read(address, count) {
      if (address === 100) return [0, 0, 6000, (9 << 8) | ((control & 4 ? 0 : 1) << 4), 10000, 0, 0];
      if (address === 300) return [control, 10000, 6000];
      if (address === 400) return diagnostic.slice(0, count);
      assert.fail(`Unexpected read ${address}`);
    },
    async write(address, words) {
      writes.push([address, [...words]]);
      if (address === 200) control = words[0];
      else {
        assert.equal(address, 500);
        assert.equal(words[0] & 0x2000, 0, 'connecting must not change parameters');
        const offset = (words[0] & 0x1fff) - 4828;
        diagnostic = words[0] & 0x8000
          ? [0x8000, ({8: 0, 17: 2, 19: 50, 21: 6000, 23: 3000})[offset]] : [0, 0];
      }
    },
  };
  return { service: new DeviceService(config, client), writes };
}

test('connecting reads the real delay without operating outputs or changing parameters', async () => {
  const { service, writes } = connectedFixture();
  try {
    const result = await service.connect({host: 'localhost', port: 502, unit: 1, poll: 1000});
    assert.equal(result.parameters.delay, 2);
    assert.equal(result.parameters.normal, 6);
    assert.equal(result.fresh, true);
    assert.equal(result.telemetry.timerStartEstimated, true);
    assert.equal(writes.some(([address]) => address === 200), false);
    assert.equal(remainingLowFlowSeconds(2, result.telemetry.timerStartedAt, result.telemetry.timestamp), 120);
  } finally { await service.disconnect(); }
});

test('reset observes RES during the pulse and synchronizes the following RUN', async () => {
  const { service, writes } = connectedFixture();
  try {
    await service.connect({host: 'localhost', port: 502, unit: 1, poll: 1000});
    const result = await service.control({action: 'reset-timer'});
    assert.equal(result.telemetry.timerState, 1);
    assert.equal(result.telemetry.timerStartEstimated, false);
    assert.equal(result.controls.resetPending, false);
    assert.deepEqual(writes.filter(([address]) => address === 200), [[200, [38]], [200, [34]]]);
  } finally { await service.disconnect(); }
});

test('zero delay and interpolated frontend seconds never produce negative time', () => {
  assert.equal(remainingLowFlowSeconds(0, 1000, 1000), 0);
  assert.equal(remainingLowFlowSeconds(1, 1000, 2000), 59);
  assert.equal(remainingLowFlowSeconds(1, 1000, 80000), 0);
});
