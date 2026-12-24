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

	renderSparkChart: function(points, key, title, unit, color) {
		var w = 440, h = 110, pad = 26;
		if (!points || points.length < 2) {
			return E('div', {
				'style': 'flex:1;min-width:280px;padding:10px 12px;border:1px solid rgba(128,128,128,0.2);border-radius:6px;'
			}, [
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

		var box = E('div', {
			'style': 'flex:1;min-width:280px;padding:10px 12px;border:1px solid rgba(128,128,128,0.2);border-radius:6px;'
		}, [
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
			dom.content(el, E('div', { 'style': 'display:flex;flex-wrap:wrap;gap:12px;' }, [
				self.renderSparkChart(pts, 'p', _('Power History'), 'W', '#16a34a'),
				self.renderSparkChart(pts, 'v', _('Voltage History'), 'V', '#2563eb')
			]));
		}).catch(function() {});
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
				'style': 'display:flex;justify-content:space-between;align-items:center;margin-bottom:14px;'
			}, [
				E('span', {}, _('ALARM: ') + (s.alarm_reason || _('Threshold exceeded'))),
				E('button', {
					'class': 'cbi-button cbi-button-negative',
					'click': function() {
						callSetBuzzer(0).then(function() {
							ui.addNotification(null, E('p', _('Buzzer silenced.')));
							self.refreshNow();
						});
					}
				}, _('Silence Buzzer'))
			]));
		}

		/* Top Global Summary + Total ON / Total OFF */
		var topBar = E('div', {
			'class': 'cbi-section',
			'style': 'padding:14px 16px;margin-bottom:18px;display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:14px;'
		});

		var metrics = E('div', {
			'style': 'display:flex;flex-wrap:wrap;gap:22px;align-items:center;'
		}, [
			[ _('Total Power'), fmt(s.total_power, 1) + ' W', '#16a34a' ],
			[ _('Voltage'), fmt(s.voltage, 1) + ' V', '#2563eb' ],
			[ _('Total Current'), fmt(s.total_current, 1) + ' A', '#0891b2' ],
			[ _('Frequency'), fmt(s.freq, 1) + ' Hz', '#7c3aed' ],
			[ _('Total Energy'), fmt(s.total_energy, 2) + ' kWh', '#d97706' ]
		].map(function(c) {
			return E('div', { 'style': 'border-left:3px solid ' + c[2] + ';padding-left:10px;' }, [
				E('div', { 'style': 'font-size:11px;opacity:0.75;' }, c[0]),
				E('div', { 'style': 'font-size:20px;font-weight:700;' }, c[1])
			]);
		}));

		var globalBtns = E('div', { 'style': 'display:flex;gap:8px;flex-wrap:wrap;' }, [
			E('button', {
				'class': 'cbi-button cbi-button-apply',
				'click': function() {
					if (!confirm(_('Turn ON ALL outlets across all boards?')))
						return;
					callSetAll(1).then(function() {
						ui.addNotification(null, E('p', _('All outlets turned ON.')));
						self.refreshNow();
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
						self.refreshNow();
					});
				}
			}, _('Total OFF'))
		]);

		topBar.appendChild(metrics);
		topBar.appendChild(globalBtns);
		container.appendChild(topBar);

		/* Outlet Groups Quick Bar (when configured) */
		if (data.groups && data.groups.length > 0) {
			var grpSec = E('div', {
				'class': 'cbi-section',
				'style': 'padding:10px 14px;margin-bottom:16px;display:flex;flex-wrap:wrap;gap:10px;align-items:center;'
			}, [
				E('strong', { 'style': 'font-size:13px;margin-right:4px;' }, _('Outlet Groups') + ':')
			]);
			data.groups.forEach(function(g) {
				grpSec.appendChild(E('div', {
					'style': 'display:flex;align-items:center;gap:6px;padding:4px 10px;border:1px solid rgba(128,128,128,0.25);border-radius:6px;'
				}, [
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

		/* Per-board left-summary + right-outlets layout */
		(data.boards || []).forEach(function(bd) {
			var boardWrap = E('div', {
				'class': 'cbi-section',
				'style': 'display:flex;flex-wrap:wrap;gap:14px;padding:14px 16px;margin-bottom:16px;align-items:stretch;'
			});

			/* Left panel: Board summary & master controls */
			var leftPanel = E('div', {
				'style': 'flex:0 0 220px;min-width:200px;display:flex;flex-direction:column;justify-content:space-between;border-right:1px solid rgba(128,128,128,0.2);padding-right:14px;'
			}, [
				E('div', {}, [
					E('div', { 'style': 'display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;' }, [
						E('strong', { 'style': 'font-size:15px;' }, bd.name),
						E('span', {
							'style': 'padding:2px 8px;border-radius:4px;font-size:11px;color:#fff;background:' +
								(bd.online ? '#16a34a' : '#dc2626') + ';'
						}, bd.online ? _('Online') : _('Offline'))
					]),
					E('div', { 'style': 'display:grid;grid-template-columns:1fr 1fr;gap:6px 10px;font-size:13px;margin-bottom:12px;' }, [
						E('div', {}, [ E('span', { 'style': 'opacity:0.7;' }, _('Voltage') + ': '), E('strong', {}, fmt(bd.voltage, 1) + 'V') ]),
						E('div', {}, [ E('span', { 'style': 'opacity:0.7;' }, _('Current') + ': '), E('strong', {}, fmt(bd.current, 1) + 'A') ]),
						E('div', {}, [ E('span', { 'style': 'opacity:0.7;' }, _('Power') + ': '), E('strong', {}, fmt(bd.power, 1) + 'W') ]),
						E('div', {}, [ E('span', { 'style': 'opacity:0.7;' }, _('Frequency') + ': '), E('strong', {}, fmt(bd.freq, 1) + 'Hz') ]),
						E('div', { 'style': 'grid-column:span 2;' }, [ E('span', { 'style': 'opacity:0.7;' }, _('Energy') + ': '), E('strong', {}, fmt(bd.energy, 2) + ' kWh') ])
					])
				]),
				E('div', { 'style': 'display:flex;flex-wrap:wrap;gap:6px;' }, [
					E('button', {
						'class': 'cbi-button cbi-button-apply',
						'style': 'flex:1;',
						'click': function() {
							callSetBoard(bd.slave, 1).then(function() {
								ui.addNotification(null, E('p', bd.name + ': ' + _('All outlets turned ON.')));
								self.refreshNow();
							});
						}
					}, _('All ON')),
					E('button', {
						'class': 'cbi-button cbi-button-reset',
						'style': 'flex:1;',
						'click': function() {
							if (!confirm(_('Turn OFF all outlets on %s?').format(bd.name)))
								return;
							callSetBoard(bd.slave, 0).then(function() {
								ui.addNotification(null, E('p', bd.name + ': ' + _('All outlets turned OFF.')));
								self.refreshNow();
							});
						}
					}, _('All OFF')),
					E('button', {
						'class': 'cbi-button',
						'style': 'width:100%;',
						'click': function() {
							if (!confirm(_('Reset accumulated kWh counter on %s?').format(bd.name)))
								return;
							callResetEnergy(bd.slave).then(function() {
								ui.addNotification(null, E('p', bd.name + ': ' + _('Energy counter reset.')));
								self.refreshNow();
							});
						}
					}, _('Reset kWh'))
				])
			]);

			/* Right panel: Outlets table */
			var tbl = E('table', { 'class': 'table cbi-section-table', 'style': 'margin:0;' }, [
				E('tr', { 'class': 'tr table-titles' }, [
					E('th', { 'class': 'th', 'style': 'width:58px;' }, _('NO.')),
					E('th', { 'class': 'th' }, _('Outlet Name')),
					E('th', { 'class': 'th', 'style': 'width:110px;' }, _('State')),
					E('th', { 'class': 'th', 'style': 'width:82px;' }, _('Power (W)')),
					E('th', { 'class': 'th', 'style': 'width:82px;' }, _('Current (A)')),
					E('th', { 'class': 'th', 'style': 'width:92px;' }, _('Energy (kWh)')),
					E('th', { 'class': 'th cbi-section-actions' }, _('Actions'))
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

				var actionBtns = [];

				/* Primary ON/OFF toggle */
				actionBtns.push(E('button', {
					'class': 'cbi-button ' + (isOn ? 'cbi-button-reset' : 'cbi-button-apply'),
					'click': function() {
						if (isOn && !confirm(_('Turn OFF #%d %s?').format(gid, o.name)))
							return;
						callOutletAction(bd.slave, o.line, isOn ? 'off' : 'on').then(function() {
							self.refreshNow();
						});
					}
				}, isOn ? _('Turn OFF') : _('Turn ON')));

				if (hasPending) {
					actionBtns.push(E('button', {
						'class': 'cbi-button cbi-button-negative',
						'click': function() {
							callOutletAction(bd.slave, o.line, 'cancel').then(function() {
								self.refreshNow();
							});
						}
					}, _('Cancel')));
				} else {
					/* Action selector for Reset / Delay ON / Delay OFF / Delay Reset */
					var sel = E('select', {
						'class': 'cbi-input-select',
						'style': 'width:auto;min-width:110px;height:30px;padding:0 6px;',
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

							var msg = '';
							if (val === 'reset')
								msg = _('Reset #%d %s (OFF for %ds then ON)?').format(gid, o.name, rintv);
							else if (val === 'delay_on')
								msg = _('Delay ON #%d %s after %ds?').format(gid, o.name, dintv);
							else if (val === 'delay_off')
								msg = _('Delay OFF #%d %s after %ds?').format(gid, o.name, dintv);
							else if (val === 'delay_reset')
								msg = _('Delay Reset #%d %s (wait %ds, OFF %ds, then ON)?').format(gid, o.name, dintv, rintv);

							if (msg && !confirm(msg))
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
					]);
					actionBtns.push(sel);
				}

				tbl.appendChild(E('tr', { 'class': 'tr' }, [
					E('td', { 'class': 'td' }, [
						E('strong', {}, '#' + gid),
						E('div', { 'style': 'font-size:10px;opacity:0.6;' }, 'S' + bd.slave + '-' + o.line)
					]),
					E('td', { 'class': 'td' }, E('strong', {}, o.name)),
					E('td', { 'class': 'td' }, E('span', {
						'style': 'display:inline-block;min-width:52px;text-align:center;padding:2px 8px;border-radius:4px;font-size:12px;font-weight:600;color:#fff;background:' + badgeColor + ';'
					}, badgeText)),
					E('td', { 'class': 'td' }, fmt(o.power, 1)),
					E('td', { 'class': 'td' }, fmt(o.current, 1)),
					E('td', { 'class': 'td' }, fmt(o.energy, 2)),
					E('td', { 'class': 'td cbi-section-actions' },
						E('div', { 'style': 'display:flex;gap:6px;justify-content:flex-end;align-items:center;flex-wrap:wrap;' }, actionBtns))
				]));
			});

			var rightPanel = E('div', { 'style': 'flex:1;min-width:520px;overflow-x:auto;' }, [ tbl ]);
			boardWrap.appendChild(leftPanel);
			boardWrap.appendChild(rightPanel);
			container.appendChild(boardWrap);
		});

		/* Environment Sensors & IO */
		if (data.sensors) {
			var sensSec = E('div', { 'class': 'cbi-section', 'style': 'padding:14px 16px;' }, [
				E('h3', { 'style': 'margin-top:0;' }, _('Environment Sensors & Digital IO'))
			]);
			var sGrid = E('div', {
				'style': 'display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:10px;margin-bottom:12px;'
			});
			(data.sensors.temp_hum || []).forEach(function(th) {
				sGrid.appendChild(E('div', {
					'style': 'padding:10px 12px;border:1px solid rgba(128,128,128,0.25);border-radius:6px;'
				}, [
					E('div', { 'style': 'font-size:12px;opacity:0.75;' }, _('Temp/Hum #') + th.id),
					E('div', { 'style': 'font-size:16px;font-weight:600;margin-top:4px;' },
						th.online ? (fmt(th.temp, 1) + ' °C  /  ' + fmt(th.humidity, 1) + ' %') : _('Offline'))
				]));
			});
			sensSec.appendChild(sGrid);

			var ioRow = E('div', { 'style': 'display:flex;flex-wrap:wrap;gap:8px;' });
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
			E('div', { 'id': 'pdu-history-container' }, E('div', { 'style': 'display:flex;flex-wrap:wrap;gap:12px;' }, [
				this.renderSparkChart(pts, 'p', _('Power History'), 'W', '#16a34a'),
				this.renderSparkChart(pts, 'v', _('Voltage History'), 'V', '#2563eb')
			]))
		]);

		var root = E('div', {}, [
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
