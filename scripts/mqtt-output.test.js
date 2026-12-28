import assert from "node:assert/strict";
import { EventEmitter, once } from "node:events";
import net from "node:net";
import test from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import { defaultMqttConfig, mqttConfig, mqttConnectionConfig, MqttOutputService } from "../server/mqtt.js";
import { createServer } from "../server/index.js";

const config = { ...defaultMqttConfig, topic: "ax/ei/factory/line/pf/device" };
const sample = () => ({
  status: "connected", fresh: true,
  connection: { host: "192.168.1.10", unit: 1, poll: 1000 },
  telemetry: { flow: 125, pressure: 5.8, timestamp: Date.now(), tick: 1 },
});
class FakeClient extends EventEmitter {
  connected = false;
  messages = [];
  publish(topic, payload, options, callback) {
    this.messages.push({ topic, payload: JSON.parse(payload), options });
    callback(this.publishError);
  }
  end() { this.connected = false; this.emit("close"); }
  ready() { this.connected = true; this.emit("connect"); }
}
function setup(t) {
  const state = sample();
  const clients = [];
  const service = new MqttOutputService({ snapshot: () => state }, (url, options) => {
    const client = new FakeClient();
    client.url = url;
    client.options = options;
    clients.push(client);
    return client;
  });
  t.after(() => service.stop());
  return { state, clients, service };
}

test("validates topic templates, broker protocol, interval and credentials before connecting", () => {
  assert.equal(defaultMqttConfig.topic, "ax/ei/+/+/+/+/+/+/+/+/+/pf/+");
  for (const topic of ["", " ", defaultMqttConfig.topic, "a/#", "a\0b", "\ud800"])
    assert.throws(() => mqttConfig({ ...config, topic }), { status: 400 });
  for (const brokerUrl of ["http://localhost", "mqtt://user:secret@localhost", "mqtt://localhost/path", "invalid"])
    assert.throws(() => mqttConfig({ ...config, brokerUrl }), { status: 400 });
  for (const interval of [0, 99, 60001, 1.5, "1000"])
    assert.throws(() => mqttConfig({ ...config, interval }), { status: 400 });
  assert.throws(() => mqttConfig({ ...config, password: 42 }), { status: 400 });
  assert.equal(mqttConfig({ ...config, brokerUrl: "mqtts://example.com:8883" }).topic, config.topic);
});

test("publishes both fields in one JSON message, preserving units and zero values", (t) => {
  const { state, clients, service } = setup(t);
  service.start({ ...config, auth: "basic", username: "operator", password: "secret" });
  clients[0].ready();
  assert.deepEqual(clients[0].messages, [{
    topic: config.topic, payload: { rawAirFlow: 125, rawAirPressure: 5.8 },
    options: { qos: 0, retain: false },
  }]);
  assert.equal(clients[0].options.password, "secret");
  assert.equal(clients[0].options.queueQoSZero, false);
  assert.equal(JSON.stringify(service.snapshot()).includes("secret"), false);
  service.publish();
  assert.equal(clients[0].messages.length, 1, "same sample is not sent twice");
  Object.assign(state.telemetry, { flow: 0, pressure: 0, tick: 2 });
  service.publish();
  assert.deepEqual(clients[0].messages[1].payload, { rawAirFlow: 0, rawAirPressure: 0 });
  assert.equal(service.snapshot().publishedCount, 2);
});

test("skips stale, invalid and disconnected data and resumes with fresh samples", (t) => {
  const { state, clients, service } = setup(t);
  state.fresh = false;
  service.start(config);
  clients[0].ready();
  assert.equal(clients[0].messages.length, 0);
  state.fresh = true;
  state.status = "disconnected";
  service.publish();
  assert.equal(clients[0].messages.length, 0);
  state.status = "connected";
  state.telemetry.flow = NaN;
  service.publish();
  assert.equal(clients[0].messages.length, 0);
  state.telemetry.flow = 10;
  clients[0].connected = false;
  service.publish();
  assert.equal(clients[0].messages.length, 0);
  clients[0].ready();
  assert.equal(clients[0].messages.length, 1);
  service.stop();
  state.telemetry.tick++;
  service.publish();
  assert.equal(clients[0].messages.length, 1);
  assert.equal(service.snapshot().status, "disconnected");
});

test("invalid edits preserve a running output; replacement and delayed events are isolated", (t) => {
  const { clients, service } = setup(t);
  service.start(config);
  clients[0].ready();
  assert.throws(() => service.start(defaultMqttConfig));
  assert.equal(service.snapshot().enabled, true);
  assert.equal(clients[0].connected, true);
  service.start({ ...config, topic: "new/topic" });
  assert.equal(clients[0].connected, false);
  clients[0].emit("error", new Error("old connection"));
  clients[0].ready();
  assert.equal(service.snapshot().status, "connecting");
  clients[1].ready();
  assert.equal(clients[1].messages[0].topic, "new/topic");
  clients[1].emit("error", new Error("Connection refused"));
  assert.equal(service.snapshot().lastError, "Connection refused");
  clients[1].emit("close");
  assert.equal(service.snapshot().enabled, true, "enabled output stays on during broker reconnects");
  clients[1].emit("reconnect");
  assert.equal(service.snapshot().status, "connecting");
  clients[1].ready();
  assert.equal(service.snapshot().lastError, null);
  service.stop();
  assert.equal(service.snapshot().enabled, false);
});

test("failed publishes are reported and retried without counting them as sent", (t) => {
  const { clients, service } = setup(t);
  service.start(config);
  clients[0].publishError = new Error("socket closed");
  clients[0].ready();
  assert.equal(service.snapshot().publishedCount, 0);
  assert.equal(service.snapshot().lastError, "socket closed");
  clients[0].publishError = null;
  service.publish();
  assert.equal(service.snapshot().publishedCount, 1);
  assert.equal(service.snapshot().lastError, null);
});

test("connection settings validate QoS, client IDs and certificate mode", () => {
  assert.equal(mqttConnectionConfig({ ...config, brokerUrl: "tcp://localhost:1888" }).brokerUrl, "mqtt://localhost:1888");
  assert.equal(mqttConnectionConfig({ ...config, brokerUrl: "ssl://localhost:8883" }).brokerUrl, "mqtts://localhost:8883");
  for (const qos of [-1, 3, "1", 1.5]) assert.throws(() => mqttConnectionConfig({ ...config, qos }), { status: 400 });
  for (const clientId of [12, "bad\0id", "\ud800"]) assert.throws(() => mqttConnectionConfig({ ...config, clientId }), { status: 400 });
  assert.throws(() => mqttConnectionConfig({ ...config, brokerUrl: "mqtt://localhost:0" }), { status: 400 });
  assert.throws(() => mqttConnectionConfig({ ...config, auth: "unknown" }), { status: 400 });
  assert.throws(() => mqttConnectionConfig({ ...config, auth: "certificates" }), /requires TLS/);
  assert.throws(() => mqttConnectionConfig({ ...config, brokerUrl: "ssl://localhost:8883", auth: "certificates", ca: "", cert: "invalid", key: "invalid" }), /Invalid MQTT certificate/);
  const none = mqttConnectionConfig({ ...config, username: "ignored", password: "ignored", key: "ignored" });
  assert.equal(none.username, "");
  assert.equal(none.password, "");
  assert.equal(none.key, undefined);
});

test("QoS 1 keeps only one pending message across reconnection until acknowledged", (t) => {
  const { clients, service, state } = setup(t);
  service.start({ ...config, qos: 1, clientId: "12" });
  const client = clients[0];
  let acknowledge;
  client.publish = (topic, payload, options, callback) => {
    client.messages.push({ topic, payload: JSON.parse(payload), options });
    acknowledge = callback;
  };
  client.ready();
  assert.equal(client.options.clientId, "12");
  assert.equal(client.messages[0].options.qos, 1);
  assert.equal(service.snapshot().publishedCount, 0);
  client.connected = false;
  client.emit("close");
  state.telemetry.tick++;
  client.ready();
  assert.equal(client.messages.length, 1);
  acknowledge();
  assert.equal(service.snapshot().publishedCount, 1);
  service.publish();
  assert.equal(client.messages.length, 2);
});

test("connection probes report failures and close without changing live output", async (t) => {
  const { clients, service } = setup(t);
  service.start(config);
  clients[0].ready();
  const before = service.snapshot();
  const failed = service.testConnection(config);
  const rejected = assert.rejects(failed, /bad credentials/);
  clients[1].emit("error", new Error("bad credentials"));
  await rejected;
  assert.equal(clients[1].options.reconnectPeriod, 0);
  assert.deepEqual(service.snapshot(), before);
  const success = service.testConnection(config);
  clients[2].ready();
  assert.deepEqual(await success, { ok: true });
  assert.equal(clients[2].connected, false);
  assert.equal(clients[2].messages.length, 0);
  assert.deepEqual(service.snapshot(), before);
});

// A local MQTT 3.1.1 peer checks actual bytes from MQTT.js without external services.
for (const qos of [0, 1, 2]) test(`HTTP configuration publishes with QoS ${qos} over a real MQTT socket and stops cleanly`, { timeout: 10000 }, async (t) => {
  const packets = [];
  const connections = [];
  const sockets = new Set();
  const broker = net.createServer((socket) => {
    sockets.add(socket);
    socket.on("error", () => {});
    socket.on("close", () => sockets.delete(socket));
    let pending = Buffer.alloc(0);
    socket.on("data", (chunk) => {
      pending = Buffer.concat([pending, chunk]);
      while (pending.length >= 2) {
        let length = 0, multiplier = 1, offset = 1, byte;
        do {
          if (offset >= pending.length) return;
          byte = pending[offset++];
          length += (byte & 127) * multiplier;
          multiplier *= 128;
        } while (byte & 128);
        if (pending.length < offset + length) return;
        const type = pending[0] >> 4;
        const body = pending.subarray(offset, offset + length);
        if (type === 1) {
          let fieldOffset = 10;
          const field = () => {
            const size = body.readUInt16BE(fieldOffset);
            const text = body.subarray(fieldOffset + 2, fieldOffset + 2 + size).toString();
            fieldOffset += 2 + size;
            return text;
          };
          const clientId = field();
          const username = body[7] & 128 ? field() : "";
          const password = body[7] & 64 ? field() : "";
          connections.push({ clientId, username, password });
          socket.write(Buffer.from([0x20, 2, 0, 0]));
        }
        if (type === 12) socket.write(Buffer.from([0xd0, 0]));
        if (type === 3) {
          const topicLength = body.readUInt16BE(0);
          const receivedQos = (pending[0] >> 1) & 3;
          assert.equal(receivedQos, qos);
          packets.push({
            topic: body.subarray(2, 2 + topicLength).toString(),
            payload: JSON.parse(body.subarray(2 + topicLength + (receivedQos ? 2 : 0)).toString()),
          });
          if (receivedQos) socket.write(Buffer.from([receivedQos === 1 ? 0x40 : 0x50, 2, ...body.subarray(2 + topicLength, 4 + topicLength)]));
        }
        if (type === 6) socket.write(Buffer.from([0x70, 2, ...body.subarray(0, 2)]));
        pending = pending.subarray(offset + length);
      }
    });
  });
  t.after(async () => {
    for (const socket of sockets) socket.destroy();
    await new Promise((resolve) => broker.close(resolve));
  });
  broker.listen(0, "127.0.0.1");
  await once(broker, "listening");
  const state = sample();
  const server = createServer({ snapshot: () => state });
  t.after(async () => {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const base = `http://127.0.0.1:${server.address().port}/api/mqtt`;
  const post = (path, body, headers = {}) => fetch(base + path, {
    method: "POST", headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify(body),
  });
  assert.equal((await post("/connect", defaultMqttConfig)).status, 400);
  assert.equal((await post("/connect", config, { origin: "https://other.example" })).status, 403);
  const connection = {
    ...config, qos, interval: 100, brokerUrl: `tcp://127.0.0.1:${broker.address().port}`,
    auth: "basic", clientId: "connector-12", username: "test-user", password: "test-password",
  };
  const probe = await post("/test", { ...connection, topic: defaultMqttConfig.topic });
  assert.equal(probe.status, 200);
  assert.deepEqual(await probe.json(), { ok: true });
  assert.equal(packets.length, 0, "connection test must not publish");
  assert.equal((await (await fetch(base + "/status")).json()).status, "disconnected");
  const response = await post("/connect", {
    ...connection,
  });
  assert.equal(response.status, 200);
  for (let i = 0; i < 100 && packets.length === 0; i++) await delay(20);
  assert.deepEqual(packets, [{
    topic: config.topic, payload: { rawAirFlow: 125, rawAirPressure: 5.8 },
  }]);
  let status;
  for (let i = 0; i < 100; i++) {
    status = await (await fetch(base + "/status")).json();
    if (status.publishedCount === 1) break;
    await delay(20);
  }
  assert.equal(status.status, "connected");
  assert.equal(status.publishedCount, 1);
  assert.equal(JSON.stringify(status).includes("test-password"), false);
  assert.deepEqual(connections, Array(2).fill({ clientId: "connector-12", username: "test-user", password: "test-password" }));
  assert.equal((await post("/test", connection)).status, 400, "testing an active client ID would disconnect the publisher");
  state.fresh = false;
  state.telemetry.tick++;
  await delay(150);
  assert.equal(packets.length, 1);
  state.fresh = true;
  for (let i = 0; i < 100 && packets.length < 2; i++) await delay(20);
  assert.equal(packets.length, 2);
  assert.equal((await post("/disconnect", {})).status, 200);
  state.telemetry.tick++;
  await delay(150);
  assert.equal(packets.length, 2);
  assert.equal((await (await fetch(base + "/status")).json()).status, "disconnected");
});
