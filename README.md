# FESTO MSE6-C2M / FB36

A React and TypeScript application with a Node.js Modbus TCP backend for the Festo MSE6-C2M energy-saving module and CPX-FB36 bus node.

Monitor flow, outlet pressure, air consumption and estimated cost. Control automatic/manual mode, the shutoff valve and consumption reset, and configure pressure and standby parameters. The interface supports English and Chinese and saves connection settings and parameter drafts in the browser.

## Development

Requires Node.js 24 and npm. In the project directory:

```sh
npm ci
npm run dev
```

Open **http://127.0.0.1:5173**. This starts both the frontend and backend. To run them separately, use `npm run server:dev` and `npm run dev:ui` in separate terminals. Stop an existing instance before starting another.

## Device configuration

The backend computer must reach the FB36 over Modbus TCP. The backend automatically loads `server/fb36.config.local.json`. For a new installation:

```sh
cp -n server/fb36.config.example.json server/fb36.config.local.json
```

The example maps module 0 (C2M) and module 1 (FB36):

| Setting | Address |
| --- | --- |
| `inputBase` | 45392 |
| `outputBase` | 40001 |
| `outputEchoBase` | 45399 |
| `diagnosticInput` | 45403 |
| `diagnosticOutput` | 40004 |

These are direct PDU addresses; do not subtract 40001 or 1. Confirm the layout against the device's built-in **Modbus/TCP** page and match the configured units. Set `mappingConfirmed: true` to enable reads and `writesEnabled: true` to enable controls. Restart the backend after editing configuration.

Enter the device IP, port (normally 502) and Unit ID on the **Device connection** page. Read device parameters before applying changes, and use manual mode when editing them. With diagnostic and output feedback mappings configured, connecting reads the actual device parameters. On a writable automatic connection, the backend then supervises the countdown, including a timer that was already running or complete when connected.

Selecting **Automatic mode** enables automatic control and automatic standby. When the dashboard countdown reaches zero, or the module reports timer completion earlier, the backend writes the configured standby pressure and holds that target until **Reset timer** is clicked. This works while the browser is closed as long as the backend remains connected. Read-only connections do not send pressure commands. The output-pressure measurement continues to show actual pressure; selecting a lower target does not mean the measured pressure has already reached it.

The automatic control delay is in **minutes**; the dashboard shows **minutes:seconds** and updates between polls. The module exposes timer states, not remaining seconds, so joining an active timer starts an estimated countdown from the first observed sample. Polling gaps retain that deadline. The backend schedules a fresh poll at the deadline, verifies the writes through FB36 output feedback, and the dashboard then shows **0:00 · Switched to standby pressure**. Communication errors are reported instead of claiming successful standby.

The held state uses C2M USER variable-pressure regulation (`Am.2 = standby`, `Am.0.0 = 0`, `Am.0.1 = 0`, `Am.0.3–4 = 3`). `Am.0.5` remains set as an application marker; its automatic function is inactive in USER mode. The dashboard keeps **Automatic mode** selected while this marker and the standby pressure match, including after reconnecting. Flow increases and hardware timer resets cannot release this pressure target. The prior manual pressure is retained by the running backend and restored when leaving standby; after a backend restart, the previous manual value must be set again if needed.

**Reset timer** first waits for USER mode and timer reset feedback, then enters AUTO with automatic standby temporarily disabled. It confirms a working-pressure AUTO state and an open valve before re-enabling automatic standby; AUTO_SHUTOFF and AUTO_STANDBY do not count as a successful return to working pressure. This restores the configured normal working pressure without depending on which external timer-reset source is selected. A fresh low-flow countdown starts when the module reports RUN. With a zero-minute delay, low flow can immediately select standby again. Clicking the already-selected **Automatic mode** button does not release held standby. Explicitly selecting **Manual mode** exits automatic control and restores the saved manual pressure.

Protocol references: MSE6-C2M operating instructions, 2024-12d, sections 6.1.5, 6.2.2 and 10.6.1. For CPX-FB36, section 9.3 describes Remote I/O and the Modbus TCP protocol selection. The existing FB36 register mapping remains unchanged.

Run the simulated control regressions without connecting hardware:

```sh
node --test scripts/standby-control.test.js
```

## MQTT Output

Open **MQTT Output** next to **Device connection**. The connection form has separate Protocol (`tcp://` or `ssl://`), Host, Port, Client ID, QoS (0/1/2), and Authentication settings. Authentication supports None, Basic Authentication, or Certificates (PEM client certificate/private key and optional CA certificate, with TLS verification enabled). **Save** saves the connection settings in this browser; **Cancel** restores the saved settings. **Test connection** checks the broker handshake without publishing or changing the active output. Stop an existing output before testing its explicit Client ID against the same broker, to avoid disconnecting it.

The backend must be able to reach the broker; `localhost` refers to the backend computer or container. Configure the publish topic and interval (100–60000 ms; default 1000 ms) in the output panel.

The default topic template is `ax/ei/+/+/+/+/+/+/+/+/+/pf/+`. Replace each `+` with its actual topic level, or enter a different complete topic. MQTT publish topics cannot contain `+` or `#`, so the template must be completed before enabling output.

Turning on the **MQTT output** switch uses the saved connection settings to publish one JSON message containing both measured values:

```json
{"rawAirFlow":125,"rawAirPressure":5.8}
```

`rawAirFlow` is flow in **l/min**, and `rawAirPressure` is outlet pressure in **bar**, using the same converted measurements as the dashboard. Output uses the selected QoS (default 0) without retained messages, with at most one message in flight. New samples are not queued while disconnected; QoS 1/2 may retransmit an in-flight message after reconnecting. Only new, finite, fresh samples from a connected device are sent. If the publish interval is shorter than the device polling interval, unchanged samples are skipped. Broker network interruptions trigger reconnection; invalid credentials are reported in the panel. The counter records local socket sends for QoS 0 and completed broker acknowledgments for QoS 1/2.

Non-secret form settings are saved in this browser; passwords and certificate material are not saved in browser storage or returned by the status API. Publishing continues when you navigate away or close the browser while the backend and device connection remain running. After restarting the backend, reconnect the device and enable MQTT output again. Turning off the **MQTT output** switch stops the MQTT connection and timer independently of device control. The switch remains on while the broker reconnects and can still be turned off when there are unsaved edits or an invalid topic draft.

Run the MQTT validation, lifecycle, and local TCP integration checks with:

```sh
node --test scripts/mqtt-output.test.js
```

## Deployment

```sh
npm ci
npm run build
npm start
```

Open **http://127.0.0.1:3001**. Node.js serves the built frontend and API; keep it running on a computer with device-network access.

`FB36_CONFIG` overrides the local configuration path. The server listens on localhost; remote access requires an authenticated reverse proxy and `UI_ORIGIN` set to its browser-facing origin.

### Docker Compose package

The `deploy` folder contains the Linux amd64 Docker image archive `festo-c2m-config.tar` and `compose.yaml`. Copy both files to the deployment computer, then run these commands from their directory:

```sh
docker load -i festo-c2m-config.tar
# Review configs.fb36.content in compose.yaml before enabling device reads or writes.
docker compose up -d
```

Open **http://127.0.0.1:3001**. The image includes Node.js 24, the built frontend, and the backend. Compose mounts the device configuration defined in `configs.fb36.content`; no extracted source folder or image download is required. Use a current Docker Compose release supporting inline config content. The container must be able to reach the FB36 device network. After editing the configuration, run `docker compose up -d --force-recreate`.

`API_HOST` selects the backend listen address (default `127.0.0.1`). Docker uses `0.0.0.0` inside the container while Compose publishes port 3001 only on the deployment computer's localhost. For remote access, use an authenticated reverse proxy and set `UI_ORIGIN` to its browser-facing origin before starting Compose.

To rebuild the deployment image from this repository (requires internet access for the base image and npm dependencies):

```sh
docker build --platform linux/amd64 -t festo-c2m-config:latest .
docker save -o deploy/festo-c2m-config.tar festo-c2m-config:latest
```

The tar is a Docker image export for `docker load`, rather than a source-code archive.
