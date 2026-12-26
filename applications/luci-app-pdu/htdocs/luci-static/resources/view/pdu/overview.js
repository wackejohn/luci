'use strict';
'require view';
'require rpc';
'require poll';
'require ui';
'require dom';

var callPduStatus = rpc.declare({
	object: 'open_pdu',
	method: 'status'
});

var callPduHistory = rpc.declare({
	object: 'open_pdu',
	method: 'history'
});

var callGroupAction = rpc.declare({
	object: 'open_pdu',
	method: 'group_action',
	params: [ 'group', 'action' ]
});

var callOutletAction = rpc.declare({
	object: 'open_pdu',
	method: 'outlet_action',
	params: [ 'slave', 'line', 'action' ]
});

var callSetBoard = rpc.declare({
	object: 'open_pdu',
	method: 'set_board',
	params: [ 'slave', 'state' ]
});

var callSetAll = rpc.declare({
	object: 'open_pdu',
	method: 'set_all',
	params: [ 'state' ]
});

var callResetEnergy = rpc.declare({
	object: 'open_pdu',
	method: 'reset_energy',
	params: [ 'slave' ]
});

var callSetBuzzer = rpc.declare({
	object: 'open_pdu',
	method: 'set_buzzer',
	params: [ 'state' ]
});

function fmt(val, dec) {
	return (typeof val === 'number') ? val.toFixed(dec) : '-';
}

function pendingLabel(act, rem) {
	var sec = (rem > 0) ? (' ' + rem + 's') : '';
	switch (act) {
	case 'reset':       return _('Resetting') + sec;
	case 'delay_on':    return _('Delay ON') + sec;
	case 'delay_off':   return _('Delay OFF') + sec;
	case 'delay_reset': return _('Delay Reset') + sec;
	default:            return '';
	}
}

var PDU_CSS = `
.pdu-dashboard, .pdu-dashboard * { box-sizing: border-box; }
.pdu-dashboard { width: 100%; max-width: 100%; overflow-x: hidden; }

.pdu-topbar {
	display: flex; flex-wrap: wrap; justify-content: space-between;
	align-items: center; gap: 14px; padding: 14px 16px; margin-bottom: 16px;
}
.pdu-metrics {
	display: grid; grid-template-columns: repeat(5, minmax(110px, auto));
	gap: 12px 20px; flex: 1; min-width: 0;
}
.pdu-metric { border-left: 3px solid #2563eb; padding-left: 10px; min-width: 0; }
.pdu-metric-lbl { font-size: 11px; opacity: 0.72; white-space: nowrap; }
.pdu-metric-val { font-size: 19px; font-weight: 700; white-space: nowrap; }
.pdu-global-btns { display: flex; gap: 8px; flex-wrap: wrap; }

.pdu-groups {
	display: flex; flex-wrap: wrap; gap: 8px; align-items: center;
	padding: 10px 14px; margin-bottom: 16px;
}
.pdu-group-chip {
	display: flex; align-items: center; gap: 6px; padding: 5px 10px;
	border: 1px solid rgba(128,128,128,0.28); border-radius: 6px; flex-wrap: wrap;
}

.pdu-board {
	display: flex; gap: 16px; padding: 14px 16px; margin-bottom: 16px;
	align-items: stretch; width: 100%;
}
.pdu-board-left {
	flex: 0 0 215px; display: flex; flex-direction: column;
	justify-content: space-between; gap: 12px;
	border-right: 1px solid rgba(128,128,128,0.22); padding-right: 14px;
}
.pdu-board-head { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
.pdu-board-stats {
	display: grid; grid-template-columns: 1fr 1fr; gap: 6px 10px; font-size: 13px;
}
.pdu-board-stats .full { grid-column: span 2; }
.pdu-board-btns { display: flex; flex-wrap: wrap; gap: 6px; }
.pdu-board-btns .cbi-button { flex: 1; min-width: 82px; text-align: center; margin: 0; }

.pdu-board-right { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 8px; }
.pdu-outlet-header {
	display: grid;
	grid-template-columns: 62px minmax(110px, 1.4fr) 92px 80px 76px 96px minmax(195px, 1.2fr);
	gap: 8px; padding: 6px 10px; font-size: 12px; font-weight: 600; opacity: 0.72;
	border-bottom: 1px solid rgba(128,128,128,0.25); align-items: center;
}
.pdu-outlet-row {
	display: grid;
	grid-template-columns: 62px minmax(110px, 1.4fr) 92px 80px 76px 96px minmax(195px, 1.2fr);
	gap: 8px; padding: 8px 10px; align-items: center;
	border: 1px solid rgba(128,128,128,0.18); border-radius: 6px;
	background: rgba(128,128,128,0.03);
}
.pdu-outlet-id { line-height: 1.2; }
.pdu-outlet-id small { display: block; font-size: 10px; opacity: 0.6; }
.pdu-outlet-name { font-weight: 600; word-break: break-word; }
.pdu-badge {
	display: inline-block; min-width: 54px; text-align: center; padding: 3px 8px;
	border-radius: 4px; font-size: 12px; font-weight: 600; color: #fff; white-space: nowrap;
}
.pdu-val-cell { font-size: 13px; white-space: nowrap; }
.pdu-val-cell .m-lbl { display: none; font-size: 11px; opacity: 0.68; margin-right: 4px; }
.pdu-actions { display: flex; gap: 6px; justify-content: flex-end; align-items: center; }
.pdu-actions .cbi-button { margin: 0; white-space: nowrap; }
.pdu-actions select { width: auto; min-width: 112px; max-width: 140px; height: 32px; padding: 0 6px; margin: 0; }

.pdu-hist-grid { display: flex; flex-wrap: wrap; gap: 12px; }
.pdu-hist-card {
	flex: 1 1 280px; min-width: 0; padding: 10px 12px;
	border: 1px solid rgba(128,128,128,0.2); border-radius: 6px;
}

@media (max-width: 900px) {
	.pdu-metrics { grid-template-columns: repeat(2, 1fr); gap: 10px 12px; width: 100%; }
	.pdu-metric-val { font-size: 17px; }
	.pdu-global-btns { width: 100%; }
	.pdu-global-btns .cbi-button { flex: 1; text-align: center; }

	.pdu-board { flex-direction: column; padding: 12px; gap: 12px; }
	.pdu-board-left {
		flex: none; width: 100%; border-right: none; padding-right: 0;
		border-bottom: 1px solid rgba(128,128,128,0.22); padding-bottom: 12px;
	}
	.pdu-board-stats { grid-template-columns: repeat(3, 1fr); font-size: 12px; }
	.pdu-board-stats .full { grid-column: auto; }

	.pdu-outlet-header { display: none; }
	.pdu-outlet-row {
		display: grid;
		grid-template-columns: repeat(3, 1fr);
		grid-template-areas:
			"top top badge"
			"pwr cur eng"
			"act act act";
		gap: 8px 6px;
		padding: 10px 12px;
	}
	.pdu-outlet-top { grid-area: top; display: flex; align-items: baseline; gap: 6px; min-width: 0; }
	.pdu-outlet-badge-wrap { grid-area: badge; text-align: right; }
	.pdu-cell-pwr { grid-area: pwr; }
	.pdu-cell-cur { grid-area: cur; }
	.pdu-cell-eng { grid-area: eng; }
	.pdu-val-cell {
		background: rgba(128,128,128,0.07); border-radius: 4px;
		padding: 5px 6px; text-align: center; font-size: 12px; font-weight: 600;
	}
	.pdu-val-cell .m-lbl { display: block; font-weight: 400; margin-right: 0; margin-bottom: 2px; }
	.pdu-actions { grid-area: act; justify-content: stretch; width: 100%; }
	.pdu-actions .cbi-button { flex: 1; height: 34px; }
	.pdu-actions select { flex: 1.2; max-width: none; height: 34px; }
}
`;

return view.extend({
	handleSaveApply: null,
	handleSave: null,
	handleReset: null,

	load: function() {
		this.menuOpen = false;
		return Promise.all([
			callPduStatus().catch(function() { return null; }),
			callPduHistory().catch(function() { return { points: [] }; })
		]);
	},

	isUserInteracting: function() {
		if (this.menuOpen)
			return true;
		var container = document.getElementById('pdu-live-container');
		var active = document.activeElement;
		if (container && active && container.contains(active) && active.tagName === 'SELECT')
			return true;
		return false;
	},

	refreshNow: function(force) {
		var self = this;
		if (!force && self.isUserInteracting())
			return Promise.resolve();
		return callPduStatus().then(function(res) {
			if (!force && self.isUserInteracting())
				return;
			var el = document.getElementById('pdu-live-container');
			if (el)
				dom.content(el, self.renderContent(res));
		}).catch(function() {});
	},

	renderSparkChart: function(points, key, title, unit, color) {
		var w = 440, h = 110, pad = 26;
		if (!points || points.length < 2) {
			return E('div', { 'class': 'pdu-hist-card' }, [
				E('div', { 'style': 'font-size:12px;opacity:0.75;margin-bottom:6px;' }, title),
				E('div', { 'style': 'font-size:12px;opacity:0.6;padding:24px 0;text-align:center;' },
					_('Collecting history samples (every 30s)...'))
			]);
		}

		var vals = points.map(function(p) { return Number(p[key] || 0); });
		var minV = Math.min.apply(null, vals);
		var maxV = Math.max.apply(null, vals);
		if (maxV - minV < 1) {
			minV = Math.max(0, minV - 1);
			maxV = maxV + 1;
		}
		var span = maxV - minV;
		var coords = vals.map(function(v, i) {
			var x = pad + (i / (vals.length - 1)) * (w - pad * 1.4);
			var y = (h - pad) - ((v - minV) / span) * (h - pad * 1.6);
			return x.toFixed(1) + ',' + y.toFixed(1);
		}).join(' ');

		var lastVal = vals[vals.length - 1];
		var svg = '<svg viewBox="0 0 ' + w + ' ' + h + '" style="width:100%;height:110px;display:block;">' +
			'<line x1="' + pad + '" y1="' + (h - pad) + '" x2="' + (w - 10) + '" y2="' + (h - pad) + '" stroke="rgba(128,128,128,0.3)" stroke-width="1"/>' +
			'<polyline fill="none" stroke="' + color + '" stroke-width="2" points="' + coords + '"/>' +
			'<text x="' + pad + '" y="14" font-size="10" fill="currentColor" opacity="0.7">Max: ' + maxV.toFixed(1) + unit + '</text>' +
			'<text x="' + (w - 120) + '" y="14" font-size="10" fill="currentColor" opacity="0.7">Min: ' + minV.toFixed(1) + unit + '</text>' +
			'<text x="' + pad + '" y="' + (h - 6) + '" font-size="10" fill="currentColor" opacity="0.6">' + points.length + ' pts</text>' +
			'</svg>';

		var box = E('div', { 'class': 'pdu-hist-card' }, [
			E('div', { 'style': 'display:flex;justify-content:space-between;font-size:12px;margin-bottom:4px;' }, [
				E('span', { 'style': 'opacity:0.75;' }, title),
				E('strong', { 'style': 'color:' + color + ';' }, lastVal.toFixed(1) + ' ' + unit)
			])
		]);
		var holder = E('div', {});
		holder.innerHTML = svg;
		box.appendChild(holder);
		return box;
	},

	refreshHistory: function() {
		var self = this;
		return callPduHistory().then(function(hist) {
			var el = document.getElementById('pdu-history-container');
			if (!el) return;
			var pts = (hist && hist.points) || [];
			dom.content(el, E('div', { 'class': 'pdu-hist-grid' }, [
				self.renderSparkChart(pts, 'p', _('Power History'), 'W', '#16a34a'),
				self.renderSparkChart(pts, 'v', _('Voltage History'), 'V', '#2563eb')
			]));
		}).catch(function() {});
	},

	renderContent: function(data) {
		var self = this;
		var container = E('div', { 'class': 'pdu-dashboard' });

		if (!data || !data.summary) {
			container.appendChild(E('div', { 'class': 'alert-message warning' },
				_('Unable to reach open-pdud service over ubus.')));
			return container;
		}

		var s = data.summary;

		if (s.alarm) {
			container.appendChild(E('div', {
				'class': 'alert-message error',
				'style': 'display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:8px;margin-bottom:14px;'
			}, [
				E('span', {}, _('ALARM: ') + (s.alarm_reason || _('Threshold exceeded'))),
				E('button', {
					'class': 'cbi-button cbi-button-negative',
					'click': function() {
						callSetBuzzer(0).then(function() {
							ui.addNotification(null, E('p', _('Buzzer silenced.')));
							self.refreshNow(true);
						});
					}
				}, _('Silence Buzzer'))
			]));
		}

		/* Top Global Summary + Total ON / Total OFF */
		var metrics = E('div', { 'class': 'pdu-metrics' }, [
			[ _('Total Power'), fmt(s.total_power, 1) + ' W', '#16a34a' ],
			[ _('Voltage'), fmt(s.voltage, 1) + ' V', '#2563eb' ],
			[ _('Total Current'), fmt(s.total_current, 1) + ' A', '#0891b2' ],
			[ _('Frequency'), fmt(s.freq, 1) + ' Hz', '#7c3aed' ],
			[ _('Total Energy'), fmt(s.total_energy, 2) + ' kWh', '#d97706' ]
		].map(function(c) {
			return E('div', { 'class': 'pdu-metric', 'style': 'border-left-color:' + c[2] + ';' }, [
				E('div', { 'class': 'pdu-metric-lbl' }, c[0]),
				E('div', { 'class': 'pdu-metric-val' }, c[1])
			]);
		}));

		var globalBtns = E('div', { 'class': 'pdu-global-btns' }, [
			E('button', {
				'class': 'cbi-button cbi-button-apply',
				'click': function() {
					if (!confirm(_('Turn ON ALL outlets across all boards?')))
						return;
					callSetAll(1).then(function() {
						ui.addNotification(null, E('p', _('All outlets turned ON.')));
						self.refreshNow(true);
					});
				}
			}, _('Total ON')),
			E('button', {
				'class': 'cbi-button cbi-button-reset',
				'click': function() {
					if (!confirm(_('WARNING: Turn OFF ALL outlets across all boards?')))
						return;
					callSetAll(0).then(function() {
						ui.addNotification(null, E('p', _('All outlets turned OFF.')));
						self.refreshNow(true);
					});
				}
			}, _('Total OFF'))
		]);

		container.appendChild(E('div', { 'class': 'cbi-section pdu-topbar' }, [ metrics, globalBtns ]));

		/* Outlet Groups Quick Bar */
		if (data.groups && data.groups.length > 0) {
			var grpSec = E('div', { 'class': 'cbi-section pdu-groups' }, [
				E('strong', { 'style': 'font-size:13px;margin-right:4px;' }, _('Outlet Groups') + ':')
			]);
			data.groups.forEach(function(g) {
				grpSec.appendChild(E('div', { 'class': 'pdu-group-chip' }, [
					E('span', { 'style': 'font-weight:600;font-size:13px;' }, g.name + ' (' + g.count + ')'),
					E('button', {
						'class': 'cbi-button cbi-button-apply',
						'style': 'padding:2px 8px;font-size:12px;',
						'click': function() {
							callGroupAction(g.id, 'on').then(function() { self.refreshNow(true); });
						}
					}, _('ON')),
					E('button', {
						'class': 'cbi-button cbi-button-reset',
						'style': 'padding:2px 8px;font-size:12px;',
						'click': function() {
							if (!confirm(_('Turn OFF all outlets in group %s?').format(g.name))) return;
							callGroupAction(g.id, 'off').then(function() { self.refreshNow(true); });
						}
					}, _('OFF')),
					E('button', {
						'class': 'cbi-button cbi-button-action',
						'style': 'padding:2px 8px;font-size:12px;',
						'click': function() {
							if (!confirm(_('Reset all outlets in group %s?').format(g.name))) return;
							callGroupAction(g.id, 'reset').then(function() { self.refreshNow(true); });
						}
					}, _('Reset'))
				]));
			});
			container.appendChild(grpSec);
		}

		/* Per-board responsive cards */
		var isMobile = window.innerWidth <= 900;
		(data.boards || []).forEach(function(bd) {
			var leftPanel = E('div', { 'class': 'pdu-board-left' }, [
				E('div', {}, [
					E('div', { 'class': 'pdu-board-head', 'style': 'margin-bottom:10px;' }, [
						E('strong', { 'style': 'font-size:15px;' }, bd.name),
						E('span', {
							'class': 'pdu-badge',
							'style': 'min-width:44px;background:' + (bd.online ? '#16a34a' : '#dc2626') + ';'
						}, bd.online ? _('Online') : _('Offline'))
					]),
					E('div', { 'class': 'pdu-board-stats' }, [
						E('div', {}, [ E('span', { 'style': 'opacity:0.7;' }, _('Voltage') + ': '), E('strong', {}, fmt(bd.voltage, 1) + 'V') ]),
						E('div', {}, [ E('span', { 'style': 'opacity:0.7;' }, _('Current') + ': '), E('strong', {}, fmt(bd.current, 1) + 'A') ]),
						E('div', {}, [ E('span', { 'style': 'opacity:0.7;' }, _('Power') + ': '), E('strong', {}, fmt(bd.power, 1) + 'W') ]),
						E('div', {}, [ E('span', { 'style': 'opacity:0.7;' }, _('Frequency') + ': '), E('strong', {}, fmt(bd.freq, 1) + 'Hz') ]),
						E('div', { 'class': 'full' }, [ E('span', { 'style': 'opacity:0.7;' }, _('Energy') + ': '), E('strong', {}, fmt(bd.energy, 2) + ' kWh') ])
					])
				]),
				E('div', { 'class': 'pdu-board-btns' }, [
					E('button', {
						'class': 'cbi-button cbi-button-apply',
						'click': function() {
							callSetBoard(bd.slave, 1).then(function() {
								ui.addNotification(null, E('p', bd.name + ': ' + _('All outlets turned ON.')));
								self.refreshNow(true);
							});
						}
					}, _('All ON')),
					E('button', {
						'class': 'cbi-button cbi-button-reset',
						'click': function() {
							if (!confirm(_('Turn OFF all outlets on %s?').format(bd.name)))
								return;
							callSetBoard(bd.slave, 0).then(function() {
								ui.addNotification(null, E('p', bd.name + ': ' + _('All outlets turned OFF.')));
								self.refreshNow(true);
							});
						}
					}, _('All OFF')),
					E('button', {
						'class': 'cbi-button',
						'click': function() {
							if (!confirm(_('Reset accumulated kWh counter on %s?').format(bd.name)))
								return;
							callResetEnergy(bd.slave).then(function() {
								ui.addNotification(null, E('p', bd.name + ': ' + _('Energy counter reset.')));
								self.refreshNow(true);
							});
						}
					}, _('Reset kWh'))
				])
			]);

			var rightPanel = E('div', { 'class': 'pdu-board-right' }, [
				E('div', { 'class': 'pdu-outlet-header' }, [
					E('div', {}, _('NO.')),
					E('div', {}, _('Outlet Name')),
					E('div', {}, _('State')),
					E('div', {}, _('Power (W)')),
					E('div', {}, _('Current (A)')),
					E('div', {}, _('Energy (kWh)')),
					E('div', { 'style': 'text-align:right;' }, _('Actions'))
				])
			]);

			(bd.outlets || []).forEach(function(o) {
				var isOn = !!o.state;
				var hasPending = o.pending_action && o.pending_action !== 'none';
				var badgeText = hasPending ? pendingLabel(o.pending_action, o.remaining) : (isOn ? _('ON') : _('OFF'));
				var badgeColor = hasPending ? '#d97706' : (isOn ? '#16a34a' : '#64748b');
				var gid = o.global_id || o.line;
				var rintv = o.reset_interval || 5;
				var dintv = o.delay_interval || 10;

				var actionBtns = [
					E('button', {
						'class': 'cbi-button ' + (isOn ? 'cbi-button-reset' : 'cbi-button-apply'),
						'click': function() {
							callOutletAction(bd.slave, o.line, isOn ? 'off' : 'on').then(function() {
								self.refreshNow(true);
							});
						}
					}, isOn ? _('Turn OFF') : _('Turn ON'))
				];

				if (hasPending) {
					actionBtns.push(E('button', {
						'class': 'cbi-button cbi-button-negative',
						'click': function() {
							callOutletAction(bd.slave, o.line, 'cancel').then(function() {
								self.refreshNow(true);
							});
						}
					}, _('Cancel')));
				} else {
					actionBtns.push(E('select', {
						'class': 'cbi-input-select',
						'mousedown': function() { self.menuOpen = true; },
						'focus': function() { self.menuOpen = true; },
						'blur': function() {
							self.menuOpen = false;
							self.refreshNow(true);
						},
						'change': function(ev) {
							var val = ev.target.value;
							ev.target.value = '';
							self.menuOpen = false;
							ev.target.blur();
							if (!val)
								return;
							callOutletAction(bd.slave, o.line, val).then(function() {
								self.refreshNow(true);
							});
						}
					}, [
						E('option', { 'value': '' }, '+ ' + _('More...')),
						isOn ? E('option', { 'value': 'reset' }, _('Reset') + ' (' + rintv + 's)') : '',
						!isOn ? E('option', { 'value': 'delay_on' }, _('Delay ON') + ' (' + dintv + 's)') : '',
						isOn ? E('option', { 'value': 'delay_off' }, _('Delay OFF') + ' (' + dintv + 's)') : '',
						isOn ? E('option', { 'value': 'delay_reset' }, _('Delay Reset') + ' (' + dintv + '+' + rintv + 's)') : ''
					]));
				}

				if (isMobile) {
					rightPanel.appendChild(E('div', { 'class': 'pdu-outlet-row' }, [
						E('div', { 'class': 'pdu-outlet-top' }, [
							E('span', { 'style': 'font-weight:700;color:#2563eb;' }, '#' + gid),
							E('span', { 'class': 'pdu-outlet-name' }, o.name),
							E('small', { 'style': 'opacity:0.55;font-size:11px;' }, 'S' + bd.slave + '-' + o.line)
						]),
						E('div', { 'class': 'pdu-outlet-badge-wrap' },
							E('span', { 'class': 'pdu-badge', 'style': 'background:' + badgeColor + ';' }, badgeText)),
						E('div', { 'class': 'pdu-val-cell pdu-cell-pwr' }, [
							E('span', { 'class': 'm-lbl' }, _('Power')), fmt(o.power, 1) + ' W'
						]),
						E('div', { 'class': 'pdu-val-cell pdu-cell-cur' }, [
							E('span', { 'class': 'm-lbl' }, _('Current')), fmt(o.current, 1) + ' A'
						]),
						E('div', { 'class': 'pdu-val-cell pdu-cell-eng' }, [
							E('span', { 'class': 'm-lbl' }, _('Energy')), fmt(o.energy, 2) + ' kWh'
						]),
						E('div', { 'class': 'pdu-actions' }, actionBtns)
					]));
				} else {
					rightPanel.appendChild(E('div', { 'class': 'pdu-outlet-row' }, [
						E('div', { 'class': 'pdu-outlet-id' }, [
							E('strong', {}, '#' + gid),
							E('small', {}, 'S' + bd.slave + '-' + o.line)
						]),
						E('div', { 'class': 'pdu-outlet-name' }, o.name),
						E('div', {}, E('span', { 'class': 'pdu-badge', 'style': 'background:' + badgeColor + ';' }, badgeText)),
						E('div', { 'class': 'pdu-val-cell' }, fmt(o.power, 1) + ' W'),
						E('div', { 'class': 'pdu-val-cell' }, fmt(o.current, 1) + ' A'),
						E('div', { 'class': 'pdu-val-cell' }, fmt(o.energy, 2) + ' kWh'),
						E('div', { 'class': 'pdu-actions' }, actionBtns)
					]));
				}
			});

			container.appendChild(E('div', { 'class': 'cbi-section pdu-board' }, [ leftPanel, rightPanel ]));
		});

		/* Environment Sensors & IO */
		if (data.sensors) {
			var sensSec = E('div', { 'class': 'cbi-section', 'style': 'padding:14px 16px;' }, [
				E('h3', { 'style': 'margin-top:0;' }, _('Environment Sensors & Digital IO'))
			]);
			var sGrid = E('div', {
				'style': 'display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:10px;margin-bottom:12px;'
			});
			(data.sensors.temp_hum || []).forEach(function(th) {
				sGrid.appendChild(E('div', {
					'style': 'padding:10px 12px;border:1px solid rgba(128,128,128,0.25);border-radius:6px;'
				}, [
					E('div', { 'style': 'font-size:12px;opacity:0.75;' }, _('Temp/Hum #') + th.id),
					E('div', { 'style': 'font-size:15px;font-weight:600;margin-top:4px;' },
						th.online ? (fmt(th.temp, 1) + ' °C / ' + fmt(th.humidity, 1) + ' %') : _('Offline'))
				]));
			});
			sensSec.appendChild(sGrid);

			var ioRow = E('div', { 'style': 'display:flex;flex-wrap:wrap;gap:6px;' });
			(data.sensors.io || []).forEach(function(io) {
				var col = !io.online ? '#94a3b8' : (io.state ? '#dc2626' : '#16a34a');
				ioRow.appendChild(E('span', {
					'style': 'padding:4px 10px;border-radius:4px;font-size:12px;color:#fff;background:' + col + ';'
				}, 'IO-' + io.id + ': ' + (!io.online ? _('Offline') : (io.state ? _('Triggered') : _('Normal')))));
			});
			sensSec.appendChild(ioRow);
			container.appendChild(sensSec);
		}

		return container;
	},

	render: function(loaded) {
		var initialData = Array.isArray(loaded) ? loaded[0] : loaded;
		var initialHist = (Array.isArray(loaded) && loaded[1]) ? loaded[1] : { points: [] };
		var pts = initialHist.points || [];

		var histSection = E('div', { 'class': 'cbi-section', 'style': 'padding:14px 16px;margin-top:16px;' }, [
			E('h3', { 'style': 'margin-top:0;margin-bottom:10px;' }, _('Power & Voltage Trend')),
			E('div', { 'id': 'pdu-history-container' }, E('div', { 'class': 'pdu-hist-grid' }, [
				this.renderSparkChart(pts, 'p', _('Power History'), 'W', '#16a34a'),
				this.renderSparkChart(pts, 'v', _('Voltage History'), 'V', '#2563eb')
			]))
		]);

		var styleEl = E('style', {}, PDU_CSS);
		var root = E('div', {}, [
			styleEl,
			E('h2', {}, _('Smart PDU Overview & Control')),
			E('div', { 'id': 'pdu-live-container' }, this.renderContent(initialData)),
			histSection
		]);

		var self = this;
		var tick = 0;
		poll.add(function() {
			tick++;
			var p = self.refreshNow();
			if (tick % 15 === 0)
				self.refreshHistory();
			return p;
		}, 1);

		return root;
	}
});
