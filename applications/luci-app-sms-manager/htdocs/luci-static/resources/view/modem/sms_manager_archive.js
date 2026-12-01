'use strict';
'require dom';
'require rpc';
'require ui';
'require view';

var callList = rpc.declare({
	object: 'sms_manager_archive',
	method: 'list',
	params: ['box']
});

var callSync = rpc.declare({
	object: 'sms_manager_archive',
	method: 'sync'
});

var callDelete = rpc.declare({
	object: 'sms_manager_archive',
	method: 'delete',
	params: ['box', 'key']
});

var callClear = rpc.declare({
	object: 'sms_manager_archive',
	method: 'clear',
	params: ['box']
});

var callSetCron = rpc.declare({
	object: 'sms_manager_archive',
	method: 'set_cron',
	params: ['interval']
});

var callSetDeleteModem = rpc.declare({
	object: 'sms_manager_archive',
	method: 'set_delete_modem',
	params: ['enabled']
});

function downloadBlob(filename, content, mime) {
	var blob = new Blob([content], { type: mime });
	var url = URL.createObjectURL(blob);
	var a = document.createElement('a');
	a.href = url;
	a.download = filename;
	document.body.appendChild(a);
	a.click();
	document.body.removeChild(a);
	URL.revokeObjectURL(url);
}

function toCsv(rows) {
	var esc = function(v) {
		var s = String(v == null ? '' : v);
		return '"' + s.replace(/"/g, '""') + '"';
	};
	var lines = ['Number,Timestamp,State,Message'];
	rows.forEach(function(r) {
		lines.push([esc(r.number), esc(r.timestamp), esc(r.state), esc(r.text)].join(','));
	});
	return '\uFEFF' + lines.join('\r\n');
}

return view.extend({
	currentBox: 'inbox',
	filterText: '',
	archiveData: { inbox: [], sent: [], dir: '/etc/sms_archive', cron: { enabled: false, interval: 0 } },

	load: function() {
		return L.resolveDefault(callList('all'), { ok: false, inbox: [], sent: [], dir: '/etc/sms_archive' });
	},

	refreshData: function() {
		var self = this;
		return callList('all').then(function(res) {
			if (res && res.ok) {
				self.archiveData = res;
				self.renderTable();
			}
		});
	},

	renderTable: function() {
		var self = this;
		var inbox = self.archiveData.inbox || [];
		var sent = self.archiveData.sent || [];

		var inboxTab = document.getElementById('sms-arch-tab-inbox');
		var sentTab = document.getElementById('sms-arch-tab-sent');
		if (inboxTab) {
			inboxTab.textContent = _('Inbox') + ' (' + inbox.length + ')';
			inboxTab.className = 'cbi-button ' + (self.currentBox === 'inbox' ? 'cbi-button-action' : 'cbi-button-neutral');
		}
		if (sentTab) {
			sentTab.textContent = _('Sent') + ' (' + sent.length + ')';
			sentTab.className = 'cbi-button ' + (self.currentBox === 'sent' ? 'cbi-button-action' : 'cbi-button-neutral');
		}

		var pathEl = document.getElementById('sms-arch-path');
		if (pathEl) {
			var f = self.currentBox === 'inbox'
				? (self.archiveData.inbox_file || (self.archiveData.dir + '/inbox.json'))
				: (self.archiveData.sent_file || (self.archiveData.dir + '/sent.json'));
			pathEl.textContent = f;
		}

		var tbody = document.getElementById('sms-arch-tbody');
		if (!tbody) return;

		var list = self.currentBox === 'inbox' ? inbox : sent;
		var kw = (self.filterText || '').trim().toLowerCase();
		if (kw) {
			list = list.filter(function(item) {
				return (item.number || '').toLowerCase().indexOf(kw) >= 0 ||
					(item.text || '').toLowerCase().indexOf(kw) >= 0 ||
					(item.timestamp || '').toLowerCase().indexOf(kw) >= 0;
			});
		}

		var rows = [];
		if (!list.length) {
			rows.push(E('tr', { 'class': 'tr' }, [
				E('td', { 'class': 'td', 'colspan': '4', 'style': 'text-align:center;color:#888;padding:20px;' },
					_('No archived messages yet. Click Sync from Modem to save SMS locally.'))
			]));
		} else {
			list.forEach(function(item) {
				rows.push(E('tr', { 'class': 'tr' }, [
					E('td', { 'class': 'td', 'style': 'white-space:nowrap;width:16%;' }, item.number || '-'),
					E('td', { 'class': 'td', 'style': 'white-space:nowrap;width:18%;' }, item.timestamp || item.saved_at || '-'),
					E('td', { 'class': 'td', 'style': 'word-break:break-word;white-space:pre-wrap;' }, item.text || ''),
					E('td', { 'class': 'td', 'style': 'white-space:nowrap;width:80px;text-align:right;' }, [
						E('button', {
							'class': 'btn cbi-button-remove',
							'click': function() {
								callDelete(self.currentBox, item.key).then(function() {
									return self.refreshData();
								});
							}
						}, _('Delete'))
					])
				]));
			});
		}
		dom.content(tbody, rows);
	},

	render: function(data) {
		var self = this;
		if (data && data.ok)
			self.archiveData = data;

		var cronInterval = (self.archiveData.cron && self.archiveData.cron.enabled)
			? String(self.archiveData.cron.interval || 5)
			: '0';

		var cronSelect = E('select', {
			'class': 'cbi-input-select',
			'style': 'width:auto;min-width:120px;',
			'change': function(ev) {
				var val = parseInt(ev.target.value, 10) || 0;
				callSetCron(val).then(function(r) {
					if (r && r.ok) {
						ui.addTimeLimitedNotification(null, E('p', {},
							val > 0 ? _('Auto archive sync enabled') : _('Auto archive sync disabled')), 4000, 'info');
					}
				});
			}
		}, [
			E('option', { 'value': '0', 'selected': cronInterval === '0' ? 'selected' : null }, _('Auto Sync: Off')),
			E('option', { 'value': '5', 'selected': cronInterval === '5' ? 'selected' : null }, _('Every 5 min')),
			E('option', { 'value': '15', 'selected': cronInterval === '15' ? 'selected' : null }, _('Every 15 min')),
			E('option', { 'value': '60', 'selected': cronInterval === '60' ? 'selected' : null }, _('Every 1 hour'))
		]);

		var delModemChecked = (self.archiveData.delete_modem !== false);
		var delModemLabel = E('label', { 'style': 'display:inline-flex;align-items:center;gap:4px;font-size:12px;cursor:pointer;' }, [
			E('input', {
				'type': 'checkbox',
				'checked': delModemChecked ? 'checked' : null,
				'change': function(ev) {
					var on = !!ev.target.checked;
					callSetDeleteModem(on).then(function(r) {
						if (r && r.ok) {
							self.archiveData.delete_modem = on;
							ui.addTimeLimitedNotification(null, E('p', {},
								on ? _('Auto-clear modem SMS after sync enabled') : _('Auto-clear modem SMS after sync disabled')), 4000, 'info');
						}
					});
				}
			}),
			E('span', {}, _('Clear modem after sync'))
		]);

		var viewNode = E('div', { 'class': 'cbi-map' }, [
			E('h2', {}, _('Local SMS Archive')),
			E('div', { 'class': 'cbi-map-descr' },
				_('Store ModemManager SMS locally on the router, separated into Inbox and Sent files.')),

			E('div', { 'class': 'cbi-section' }, [
				E('div', { 'style': 'display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between;margin-bottom:12px;' }, [
					E('div', { 'style': 'display:flex;gap:8px;align-items:center;flex-wrap:wrap;' }, [
						E('button', {
							'id': 'sms-arch-tab-inbox',
							'class': 'cbi-button cbi-button-action',
							'click': function() { self.currentBox = 'inbox'; self.renderTable(); }
						}, _('Inbox')),
						E('button', {
							'id': 'sms-arch-tab-sent',
							'class': 'cbi-button cbi-button-neutral',
							'click': function() { self.currentBox = 'sent'; self.renderTable(); }
						}, _('Sent')),
						E('input', {
							'type': 'text',
							'class': 'cbi-input-text',
							'style': 'width:200px;',
							'placeholder': _('Search number or text...'),
							'input': function(ev) {
								self.filterText = ev.target.value;
								self.renderTable();
							}
						})
					]),
					E('div', { 'style': 'display:flex;gap:8px;align-items:center;flex-wrap:wrap;' }, [
						delModemLabel,
						cronSelect,
						E('button', {
							'class': 'btn cbi-button-apply',
							'click': function(ev) {
								var btn = ev.currentTarget;
								btn.disabled = true;
								callSync().then(function(r) {
									btn.disabled = false;
									if (r && r.ok) {
										var msg = _('Synced successfully') + ': +' + r.inbox_added + ' ' + _('Inbox') + ', +' + r.sent_added + ' ' + _('Sent');
										if (r.modem_deleted > 0)
											msg += ' (' + _('Cleared from modem') + ': ' + r.modem_deleted + ')';
										ui.addTimeLimitedNotification(null, E('p', {}, msg), 5000, 'info');
										return self.refreshData();
									} else {
										ui.addNotification(null, E('p', {}, (r && r.error) || _('Sync failed')), 'error');
									}
								}).catch(function(e) {
									btn.disabled = false;
									ui.addNotification(null, E('p', {}, String(e)), 'error');
								});
							}
						}, _('Sync from Modem')),
						E('button', {
							'class': 'btn cbi-button-neutral',
							'click': function() {
								var list = self.currentBox === 'inbox' ? (self.archiveData.inbox || []) : (self.archiveData.sent || []);
								downloadBlob('sms_' + self.currentBox + '.json', JSON.stringify(list, null, 2), 'application/json');
							}
						}, _('Export JSON')),
						E('button', {
							'class': 'btn cbi-button-neutral',
							'click': function() {
								var list = self.currentBox === 'inbox' ? (self.archiveData.inbox || []) : (self.archiveData.sent || []);
								downloadBlob('sms_' + self.currentBox + '.csv', toCsv(list), 'text/csv;charset=utf-8');
							}
						}, _('Export CSV')),
						E('button', {
							'class': 'btn cbi-button-remove',
							'click': function() {
								if (!confirm(_('Clear all archived messages in current box?')))
									return;
								callClear(self.currentBox).then(function() {
									return self.refreshData();
								});
							}
						}, _('Clear Box'))
					])
				]),

				E('div', { 'style': 'margin-bottom:8px;font-size:12px;color:#666;' }, [
					E('span', {}, _('Local file') + ': '),
					E('code', { 'id': 'sms-arch-path' }, '')
				]),

				E('table', { 'class': 'table cbi-section-table' }, [
					E('thead', {}, [
						E('tr', { 'class': 'tr table-titles' }, [
							E('th', { 'class': 'th' }, _('Number')),
							E('th', { 'class': 'th' }, _('Time')),
							E('th', { 'class': 'th' }, _('Message')),
							E('th', { 'class': 'th', 'style': 'text-align:right;' }, _('Action'))
						])
					]),
					E('tbody', { 'id': 'sms-arch-tbody' })
				])
			])
		]);

		setTimeout(function() {
			self.renderTable();
			// Background sync on open so newly received SMS are archived and cleared immediately
			L.resolveDefault(callSync(), null).then(function(r) {
				if (r && r.ok && (r.inbox_added > 0 || r.sent_added > 0))
					self.refreshData();
			});
		}, 0);
		return viewNode;
	},

	handleSaveApply: null,
	handleSave: null,
	handleReset: null
});
