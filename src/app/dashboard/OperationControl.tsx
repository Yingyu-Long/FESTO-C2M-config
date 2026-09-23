import { useEffect, useState } from "react";
import type { Parameters, Phase } from "../types";
import type { DeviceController } from "./useDevice";
import Icon from "../components/Icon";
import Panel from "../components/Panel";
import ManualPressureSetting from "./ManualPressureSetting";
import { remainingLowFlowSeconds } from "./lowFlowTimer";
import { translations, type Language } from "../../translate";

type OperationControlProps = {
  params: Parameters;
  device: DeviceController;
  phase: Phase;
  notify: (message: string) => void;
  language: Language;
};

export default function OperationControl({
  params,
  device,
  phase,
  notify,
  language,
}: OperationControlProps) {
  const {
    mode,
    enabled,
    setEnabled,
    manualOpen,
    setManualOpen,
    valveOpen,
    changeMode,
    resetTimer,
  } = device;
  const copy = translations[language].dashboard;
  const telemetry = device.backend?.telemetry;
  const timerState = telemetry?.timerState;
  const sampleTimestamp = telemetry?.timestamp;
  const [clock, setClock] = useState({ sampleTimestamp: 0, timestamp: 0 });
  useEffect(() => {
    if (!device.dataReady || timerState !== 1 || sampleTimestamp === undefined) return;
    const receivedAt = performance.now();
    const timer = setInterval(() => setClock({
      sampleTimestamp,
      timestamp: sampleTimestamp + performance.now() - receivedAt,
    }), 250);
    return () => clearInterval(timer);
  }, [device.dataReady, timerState, sampleTimestamp]);
  const timestamp = clock.sampleTimestamp === sampleTimestamp
    ? clock.timestamp : sampleTimestamp;
  const remainingDelay = telemetry && device.backend?.parameters
    ? remainingLowFlowSeconds(params.delay, telemetry.timerStartedAt, timestamp ?? telemetry.timestamp)
    : null;

  const statusLabel = !device.dataReady
    ? "—"
    : timerState === 2
      ? copy.timerComplete
      : timerState === 1
        ? remainingDelay === null
          ? copy.timerParametersRequired
          : remainingDelay > 0
            ? `${telemetry?.timerStartEstimated ? copy.timerRemainingMaximum : copy.timerRemaining} ${Math.floor(remainingDelay / 60)}:${String(remainingDelay % 60).padStart(2, "0")}`
            : `0:00 · ${copy.timerAwaitingDevice}`
        : timerState === 0
          ? copy.timerIdle
          : "—";
  const timerNotice = !device.dataReady
    ? null
    : phase === "SHUTOFF"
      ? copy.standbyPressureWaiting
      : phase === "HOLD" || (!enabled && ["NORMAL", "WAIT"].includes(phase))
        ? copy.standbyEnableRequired
        : null;

  return (
    <Panel title={copy.operationControl}>
      <div className="control-body">
        <div className="label-row">
          <span>{copy.controlMode}</span>
        </div>
        <div className="mode-switch" role="group" aria-label={copy.controlMode}>
          <button
            className={mode === "auto" ? "selected" : ""}
            disabled={!device.canControl}
            onClick={() => changeMode("auto")}
          >
            <Icon name="settings" />
            {copy.autoMode}
          </button>
          <button
            className={mode === "user" ? "selected" : ""}
            disabled={!device.canControl}
            onClick={() => changeMode("user")}
          >
            <Icon name="plug" />
            {copy.manualMode}
          </button>
        </div>
        {mode === "auto" ? (
          <>
            <div className="setting-row">
              <div>
                <strong>{copy.autoStandby}</strong>
              </div>
              <button
                className={`switch ${enabled ? "on" : ""}`}
                role="switch"
                aria-checked={enabled}
                aria-label={copy.autoStandby}
                disabled={!device.canControl}
                onClick={() => setEnabled(!enabled)}
              >
                <span />
              </button>
            </div>
            <div className="timer">
              <div className="label-row" role="timer" aria-live="off">
                <span>{copy.lowFlowTimer}</span>
                <strong>
                  {statusLabel}
                </strong>
              </div>
              <div className="timer-foot">
                <span>{device.dataReady ? copy.phase[phase] : "—"}</span>
                <button
                  className="text-button"
                  disabled={!device.canControl}
                  onClick={resetTimer}
                >
                  <Icon name="reset" size={14} />
                  {copy.restoreAndRet}
                </button>
              </div>
              {timerNotice && <p className="timer-notice">{timerNotice}</p>}
              {device.dataReady && timerState === 1 && telemetry?.timerStartEstimated && (
                <p className="timer-notice">{copy.timerEstimateNotice}</p>
              )}
            </div>
          </>
        ) : (
          <>
            <div className="setting-row">
              <div>
                <strong>{copy.shutoffValve}</strong>
              </div>
              <div className="segmented">
                <button
                  className={manualOpen ? "selected" : ""}
                  disabled={!device.canControl}
                  onClick={() => setManualOpen(true)}
                >
                  {copy.open}
                </button>
                <button
                  className={!manualOpen ? "selected" : ""}
                  disabled={!device.canControl}
                  onClick={() => setManualOpen(false)}
                >
                  {copy.closed}
                </button>
              </div>
            </div>
            <ManualPressureSetting
              key={device.settingsScope}
              device={device}
              notify={notify}
              language={language}
            />
          </>
        )}
        <div className="control-status">
          <span className={`dot ${valveOpen ? "" : "muted"}`} />
          <strong>
            {copy.shutoffValve}{" "}
            {device.dataReady ? (valveOpen ? copy.open : copy.closed) : "—"}
          </strong>
        </div>
      </div>
    </Panel>
  );
}
