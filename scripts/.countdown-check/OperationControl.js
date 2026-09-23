import { useEffect, useState } from "react";
import { Fragment, jsx, jsxs } from "react/jsx-runtime";
//#region src/app/components/Icon.tsx
var paths = {
	grid: /* @__PURE__ */ jsxs(Fragment, { children: [
		/* @__PURE__ */ jsx("rect", {
			x: "3",
			y: "3",
			width: "7",
			height: "7"
		}),
		/* @__PURE__ */ jsx("rect", {
			x: "14",
			y: "3",
			width: "7",
			height: "7"
		}),
		/* @__PURE__ */ jsx("rect", {
			x: "3",
			y: "14",
			width: "7",
			height: "7"
		}),
		/* @__PURE__ */ jsx("rect", {
			x: "14",
			y: "14",
			width: "7",
			height: "7"
		})
	] }),
	flow: /* @__PURE__ */ jsx("path", { d: "M3 7h13a3 3 0 1 0-3-3M3 12h17M3 17h10a3 3 0 1 1-3 3" }),
	pressure: /* @__PURE__ */ jsxs(Fragment, { children: [/* @__PURE__ */ jsx("path", { d: "M4 19a10 10 0 1 1 16 0M12 13l5-6M6 16h12" }), /* @__PURE__ */ jsx("circle", {
		cx: "12",
		cy: "13",
		r: "2"
	})] }),
	total: /* @__PURE__ */ jsx("path", { d: "M5 5h14v15H5zM9 2v6M15 2v6M8 12h8M8 16h5" }),
	trend: /* @__PURE__ */ jsx("path", { d: "M3 4v16h18M5 14l5-5 4 3 6-7" }),
	settings: /* @__PURE__ */ jsxs(Fragment, { children: [
		/* @__PURE__ */ jsx("path", { d: "M4 7h16M4 17h16" }),
		/* @__PURE__ */ jsx("circle", {
			cx: "9",
			cy: "7",
			r: "3",
			fill: "white"
		}),
		/* @__PURE__ */ jsx("circle", {
			cx: "15",
			cy: "17",
			r: "3",
			fill: "white"
		})
	] }),
	reset: /* @__PURE__ */ jsx("path", { d: "M4 10a8 8 0 1 1 1 8M4 4v6h6" }),
	check: /* @__PURE__ */ jsx("path", { d: "m5 12 4 4L19 6" }),
	plug: /* @__PURE__ */ jsx("path", { d: "M8 3v5M16 3v5M6 8h12v3a6 6 0 0 1-12 0zM12 17v4" }),
	arrow: /* @__PURE__ */ jsx("path", { d: "M4 12h16m-5-5 5 5-5 5" })
};
function Icon({ name, size = 20 }) {
	return /* @__PURE__ */ jsx("svg", {
		width: size,
		height: size,
		viewBox: "0 0 24 24",
		fill: "none",
		stroke: "currentColor",
		strokeWidth: "1.6",
		strokeLinecap: "round",
		strokeLinejoin: "round",
		"aria-hidden": "true",
		children: paths[name] || paths.grid
	});
}
//#endregion
//#region src/app/components/Panel.tsx
function Panel({ title, extra, children, className = "" }) {
	return /* @__PURE__ */ jsxs("section", {
		className: `panel ${className}`,
		children: [/* @__PURE__ */ jsxs("div", {
			className: "panel-heading",
			children: [/* @__PURE__ */ jsx("h2", { children: title }), extra]
		}), children]
	});
}
//#endregion
//#region src/app/config/fields.ts
var fields = [
	{
		key: "threshold",
		title: "低流量阈值",
		titleEn: "Low-flow threshold",
		unit: "l/min",
		min: 0,
		max: 32767,
		step: "any"
	},
	{
		key: "delay",
		title: "自动控制延迟",
		titleEn: "Automatic control delay",
		unit: "min",
		min: 0,
		max: 65535,
		step: 1
	},
	{
		key: "normal",
		title: "正常工作压力",
		titleEn: "Normal operating pressure",
		unit: "bar",
		min: 2.5,
		max: 10,
		step: "any"
	},
	{
		key: "standby",
		title: "待机压力",
		titleEn: "Standby pressure",
		unit: "bar",
		min: 2.5,
		max: 10,
		step: "any"
	},
	{
		key: "userPressure",
		title: "手动设定压力",
		titleEn: "Manual set pressure",
		unit: "bar",
		min: 2.5,
		max: 10,
		step: "any"
	},
	{
		key: "price",
		title: "压缩空气单价",
		titleEn: "Compressed air price",
		unit: "¥/m³",
		min: 0,
		max: 100,
		step: "any"
	},
	{
		key: "leakLimit",
		title: "压降提示阈值",
		titleEn: "Pressure-drop alert threshold",
		unit: "bar/s",
		min: .01,
		max: 10,
		step: "any"
	}
];
//#endregion
//#region src/translate.ts
var translations = {
	en: {
		nav: {
			label: "Main navigation",
			overview: "Device overview",
			parameters: "Parameters",
			connection: "Device connection"
		},
		app: {
			module: "Energy-saving module",
			language: "Language"
		},
		dashboard: {
			phase: {
				UNKNOWN: "Unknown state",
				NORMAL: "Normal supply",
				WAIT: "Low-flow timer",
				HOLD: "Waiting for auto standby",
				SHUTOFF: "Pressure shutoff",
				STANDBY: "Standby pressure",
				RISE: "Restoring pressure"
			},
			currentFlow: "Current flow",
			lowFlowThreshold: "Low-flow threshold",
			outputPressure: "Output pressure",
			targetPressure: "Target pressure",
			totalConsumption: "Total consumption",
			sessionTotal: "Session total",
			pressureChange: "Pressure change",
			leakWarning: "Abnormal pressure drop, please check",
			leakMonitoring: "Monitoring pressure drop",
			leakAssessment: "Leak assessment available after shutoff",
			operationControl: "Operation control",
			controlMode: "Control mode",
			autoMode: "Automatic mode",
			manualMode: "Manual mode",
			autoStandby: "Automatic standby",
			lowFlowTimer: "Low-flow timer",
			timerIdle: "Idle",
			timerParametersRequired: "Read device parameters to show countdown",
			timerComplete: "Timer complete",
			timerRemaining: "Est. remaining",
			timerRemainingMaximum: "Remaining at most",
			timerEstimateNotice: "Connected during timing. Countdown starts from the first observed sample; the device may finish earlier. Reset the timer to synchronize.",
			timerAwaitingDevice: "Timing · awaiting device confirmation",
			standbyEnableRequired: "Enable automatic standby to shut off the supply when the device timer completes.",
			standbyPressureWaiting: "Supply shut off. Waiting for outlet pressure to fall to the standby setting before pressure regulation resumes.",
			restoreAndRet: "Restore supply / reset timer",
			shutoffValve: "Shutoff valve",
			open: "Open",
			closed: "Closed",
			manualTargetPressure: "Manual target pressure",
			adjustPressure: "Adjust pressure",
			liveTrend: "Live trend",
			flow: "Flow",
			pressure: "Pressure",
			recentSeconds: "Last 60 seconds",
			flowTrend: "Current flow (l/min)",
			pressureTrend: "Output pressure (bar)",
			trendAria: "last 60 samples trend",
			threshold: "Dashed line: threshold",
			automaticParameters: "Automatic control parameters",
			editParameters: "Edit parameters",
			consumptionManagement: "Consumption management",
			consumptionCost: "Accumulated air cost",
			estimatedAt: "Estimated at",
			resetConsumption: "Reset consumption",
			resetTitle: "Reset accumulated consumption?",
			resetMessage: "Current accumulated consumption is",
			resetMessageEnd: ". Consumption and cost will be reset to zero.",
			cancel: "Cancel",
			confirmReset: "Confirm reset",
			resetDone: "Accumulated consumption reset"
		},
		config: {
			title: "Module parameters",
			range: "Range",
			unsaved: "Changes not applied",
			undo: "Undo changes",
			apply: "Apply parameters",
			required: "Please check the parameter range. All parameters are required.",
			pressureOrder: "Normal operating pressure must be greater than standby pressure.",
			applied: "Parameters applied"
		},
		modbus: {
			title: "Device connection",
			disconnected: "Not connected",
			host: "Device IP / hostname",
			port: "Port",
			unit: "Device ID",
			poll: "Update interval (ms)"
		}
	},
	zh: {
		nav: {
			label: "主导航",
			overview: "设备概览",
			parameters: "参数设置",
			connection: "设备连接"
		},
		app: {
			module: "节能模块",
			language: "语言"
		},
		dashboard: {
			phase: {
				UNKNOWN: "未知状态",
				NORMAL: "正常供气",
				WAIT: "低流量计时",
				HOLD: "等待开启自动待机",
				SHUTOFF: "切断降压",
				STANDBY: "待机保压",
				RISE: "恢复压力"
			},
			currentFlow: "当前流量",
			lowFlowThreshold: "低流量阈值",
			outputPressure: "输出压力",
			targetPressure: "目标压力",
			totalConsumption: "累计耗气量",
			sessionTotal: "本次累计",
			pressureChange: "压力变化",
			leakWarning: "压降异常，请检查",
			leakMonitoring: "压降监测中",
			leakAssessment: "切断后可评估泄漏",
			operationControl: "运行控制",
			controlMode: "控制模式",
			autoMode: "自动模式",
			manualMode: "手动模式",
			autoStandby: "自动待机",
			lowFlowTimer: "低流量计时",
			timerIdle: "未计时",
			timerParametersRequired: "读取设备参数后显示倒计时",
			timerComplete: "计时完成",
			timerRemaining: "预计剩余",
			timerRemainingMaximum: "剩余不超过",
			timerEstimateNotice: "连接时设备已在计时，倒计时从首次读取时开始估算，设备可能提前完成。重新计时可同步起点。",
			timerAwaitingDevice: "计时中 · 等待设备确认",
			standbyEnableRequired: "需开启自动待机，设备计时完成后才会切断供气。",
			standbyPressureWaiting: "已切断供气，等待出口压力降至待机设定值后恢复保压。",
			restoreAndRet: "恢复供气 / 重新计时",
			shutoffValve: "截止阀控制",
			open: "供气",
			closed: "切断",
			manualTargetPressure: "手动目标压力",
			adjustPressure: "调整压力",
			liveTrend: "实时趋势",
			flow: "流量",
			pressure: "压力",
			recentSeconds: "最近 60 秒",
			flowTrend: "当前流量 (l/min)",
			pressureTrend: "输出压力 (bar)",
			trendAria: "最近60个采样点趋势",
			threshold: "虚线：阈值",
			automaticParameters: "自动控制参数",
			editParameters: "编辑参数",
			consumptionManagement: "耗气量管理",
			consumptionCost: "累计用气成本",
			estimatedAt: "按",
			resetConsumption: "重置耗气量",
			resetTitle: "重置累计耗气量？",
			resetMessage: "当前累计耗气量为",
			resetMessageEnd: "。重置后耗气量与成本归零。",
			cancel: "取消",
			confirmReset: "确认重置",
			resetDone: "累计耗气量已重置"
		},
		config: {
			title: "模块参数",
			range: "范围",
			unsaved: "修改尚未应用",
			undo: "撤销修改",
			apply: "应用参数",
			required: "请检查参数范围，所有参数均为必填。",
			pressureOrder: "正常工作压力必须大于待机压力。",
			applied: "参数已应用"
		},
		modbus: {
			title: "设备连接",
			disconnected: "未连接",
			host: "设备 IP / 主机名",
			port: "端口",
			unit: "设备编号",
			poll: "更新间隔 (ms)"
		}
	}
};
//#endregion
//#region src/app/dashboard/ManualPressureSetting.tsx
var pressureField = fields.find((field) => field.key === "userPressure");
function ManualPressureSetting({ device, notify, language }) {
	const [draft, setDraft] = useState(null);
	const [error, setError] = useState("");
	const copy = translations[language].config;
	const parameters = device.backend?.parameters;
	const currentPressure = parameters?.userPressure ?? device.backend?.controls?.userPressure;
	const value = draft ?? (currentPressure == null ? "" : String(currentPressure));
	const canApply = !device.busy && !!device.backend?.canConfigure && device.mode === "user";
	const dirty = draft !== null;
	async function savePressure(event) {
		event.preventDefault();
		if (!canApply) return;
		const pressure = Number(value);
		if (value.trim() === "" || !Number.isFinite(pressure) || pressure < pressureField.min || pressure > pressureField.max) {
			setError(copy.required);
			return;
		}
		try {
			const latestParameters = parameters ?? (await device.refreshParameters()).parameters;
			if (!latestParameters) throw new Error(language === "zh" ? "未能读取设备参数，请重试。" : "Could not read device parameters. Please try again.");
			await device.applyParameters({
				...latestParameters,
				userPressure: pressure
			});
			setDraft(null);
			setError("");
			notify(copy.applied);
		} catch (error) {
			setError(error instanceof Error ? error.message : String(error));
		}
	}
	return /* @__PURE__ */ jsxs("form", {
		className: "manual-pressure",
		onSubmit: savePressure,
		children: [
			/* @__PURE__ */ jsxs("div", {
				className: "manual-pressure-controls",
				children: [/* @__PURE__ */ jsxs("label", {
					className: "field",
					children: [/* @__PURE__ */ jsx("span", { children: language === "en" ? pressureField.titleEn : pressureField.title }), /* @__PURE__ */ jsxs("div", {
						className: "input-unit",
						children: [/* @__PURE__ */ jsx("input", {
							type: "number",
							required: true,
							disabled: device.busy,
							min: pressureField.min,
							max: pressureField.max,
							step: pressureField.step,
							value,
							placeholder: "—",
							onChange: (event) => {
								setDraft(event.target.value);
								setError("");
							}
						}), /* @__PURE__ */ jsx("span", { children: pressureField.unit })]
					})]
				}), /* @__PURE__ */ jsxs("button", {
					className: "button primary",
					type: "submit",
					disabled: !canApply || !dirty,
					children: [/* @__PURE__ */ jsx(Icon, {
						name: "check",
						size: 17
					}), copy.apply]
				})]
			}),
			/* @__PURE__ */ jsxs("small", { children: [
				copy.range,
				" ",
				pressureField.min,
				" – ",
				pressureField.max,
				" ",
				pressureField.unit
			] }),
			error && /* @__PURE__ */ jsx("p", {
				role: "alert",
				children: error
			})
		]
	});
}
//#endregion
//#region src/app/dashboard/lowFlowTimer.ts
function remainingLowFlowSeconds(delayMinutes, startedAt, timestamp) {
	if (startedAt == null) return null;
	return Math.max(0, Math.ceil((startedAt + delayMinutes * 6e4 - timestamp) / 1e3));
}
//#endregion
//#region src/app/dashboard/OperationControl.tsx
function OperationControl({ params, device, phase, notify, language }) {
	const { mode, enabled, setEnabled, manualOpen, setManualOpen, valveOpen, changeMode, resetTimer } = device;
	const copy = translations[language].dashboard;
	const telemetry = device.backend?.telemetry;
	const timerState = telemetry?.timerState;
	const sampleTimestamp = telemetry?.timestamp;
	const [clock, setClock] = useState({
		sampleTimestamp: 0,
		timestamp: 0
	});
	useEffect(() => {
		if (!device.dataReady || timerState !== 1 || sampleTimestamp === void 0) return;
		const receivedAt = performance.now();
		const timer = setInterval(() => setClock({
			sampleTimestamp,
			timestamp: sampleTimestamp + performance.now() - receivedAt
		}), 250);
		return () => clearInterval(timer);
	}, [
		device.dataReady,
		timerState,
		sampleTimestamp
	]);
	const timestamp = clock.sampleTimestamp === sampleTimestamp ? clock.timestamp : sampleTimestamp;
	const remainingDelay = telemetry && device.backend?.parameters ? remainingLowFlowSeconds(params.delay, telemetry.timerStartedAt, timestamp ?? telemetry.timestamp) : null;
	const statusLabel = !device.dataReady ? "—" : timerState === 2 ? copy.timerComplete : timerState === 1 ? remainingDelay === null ? copy.timerParametersRequired : remainingDelay > 0 ? `${telemetry?.timerStartEstimated ? copy.timerRemainingMaximum : copy.timerRemaining} ${Math.floor(remainingDelay / 60)}:${String(remainingDelay % 60).padStart(2, "0")}` : `0:00 · ${copy.timerAwaitingDevice}` : timerState === 0 ? copy.timerIdle : "—";
	const timerNotice = !device.dataReady ? null : phase === "SHUTOFF" ? copy.standbyPressureWaiting : phase === "HOLD" || !enabled && ["NORMAL", "WAIT"].includes(phase) ? copy.standbyEnableRequired : null;
	return /* @__PURE__ */ jsx(Panel, {
		title: copy.operationControl,
		children: /* @__PURE__ */ jsxs("div", {
			className: "control-body",
			children: [
				/* @__PURE__ */ jsx("div", {
					className: "label-row",
					children: /* @__PURE__ */ jsx("span", { children: copy.controlMode })
				}),
				/* @__PURE__ */ jsxs("div", {
					className: "mode-switch",
					role: "group",
					"aria-label": copy.controlMode,
					children: [/* @__PURE__ */ jsxs("button", {
						className: mode === "auto" ? "selected" : "",
						disabled: !device.canControl,
						onClick: () => changeMode("auto"),
						children: [/* @__PURE__ */ jsx(Icon, { name: "settings" }), copy.autoMode]
					}), /* @__PURE__ */ jsxs("button", {
						className: mode === "user" ? "selected" : "",
						disabled: !device.canControl,
						onClick: () => changeMode("user"),
						children: [/* @__PURE__ */ jsx(Icon, { name: "plug" }), copy.manualMode]
					})]
				}),
				mode === "auto" ? /* @__PURE__ */ jsxs(Fragment, { children: [/* @__PURE__ */ jsxs("div", {
					className: "setting-row",
					children: [/* @__PURE__ */ jsx("div", { children: /* @__PURE__ */ jsx("strong", { children: copy.autoStandby }) }), /* @__PURE__ */ jsx("button", {
						className: `switch ${enabled ? "on" : ""}`,
						role: "switch",
						"aria-checked": enabled,
						"aria-label": copy.autoStandby,
						disabled: !device.canControl,
						onClick: () => setEnabled(!enabled),
						children: /* @__PURE__ */ jsx("span", {})
					})]
				}), /* @__PURE__ */ jsxs("div", {
					className: "timer",
					children: [
						/* @__PURE__ */ jsxs("div", {
							className: "label-row",
							role: "timer",
							"aria-live": "off",
							children: [/* @__PURE__ */ jsx("span", { children: copy.lowFlowTimer }), /* @__PURE__ */ jsx("strong", { children: statusLabel })]
						}),
						/* @__PURE__ */ jsxs("div", {
							className: "timer-foot",
							children: [/* @__PURE__ */ jsx("span", { children: device.dataReady ? copy.phase[phase] : "—" }), /* @__PURE__ */ jsxs("button", {
								className: "text-button",
								disabled: !device.canControl,
								onClick: resetTimer,
								children: [/* @__PURE__ */ jsx(Icon, {
									name: "reset",
									size: 14
								}), copy.restoreAndRet]
							})]
						}),
						timerNotice && /* @__PURE__ */ jsx("p", {
							className: "timer-notice",
							children: timerNotice
						}),
						device.dataReady && timerState === 1 && telemetry?.timerStartEstimated && /* @__PURE__ */ jsx("p", {
							className: "timer-notice",
							children: copy.timerEstimateNotice
						})
					]
				})] }) : /* @__PURE__ */ jsxs(Fragment, { children: [/* @__PURE__ */ jsxs("div", {
					className: "setting-row",
					children: [/* @__PURE__ */ jsx("div", { children: /* @__PURE__ */ jsx("strong", { children: copy.shutoffValve }) }), /* @__PURE__ */ jsxs("div", {
						className: "segmented",
						children: [/* @__PURE__ */ jsx("button", {
							className: manualOpen ? "selected" : "",
							disabled: !device.canControl,
							onClick: () => setManualOpen(true),
							children: copy.open
						}), /* @__PURE__ */ jsx("button", {
							className: !manualOpen ? "selected" : "",
							disabled: !device.canControl,
							onClick: () => setManualOpen(false),
							children: copy.closed
						})]
					})]
				}), /* @__PURE__ */ jsx(ManualPressureSetting, {
					device,
					notify,
					language
				}, device.settingsScope)] }),
				/* @__PURE__ */ jsxs("div", {
					className: "control-status",
					children: [/* @__PURE__ */ jsx("span", { className: `dot ${valveOpen ? "" : "muted"}` }), /* @__PURE__ */ jsxs("strong", { children: [
						copy.shutoffValve,
						" ",
						device.dataReady ? valveOpen ? copy.open : copy.closed : "—"
					] })]
				})
			]
		})
	});
}
//#endregion
export { OperationControl as default };
