'use strict';
'require view';
'require rpc';
'require ui';
'require dom';

var callGetLogs = rpc.declare({
	object: 'open_pdu',
	method: 'get_logs'
});

var callClearLogs = rpc.declare({
	object: 'open_pdu',
	method: 'clear_logs',
	params: [ 'type' ]
});

var callTestNotify = rpc.declare({
	object: 'open_pdu',
	method: 'test_notify'
});

return view.extend({
	handleSaveApply: null,
	handleSave: null,
	handleReset: null,

	load: function() {
		return callGetLogs().catch(function() { return { ops: [], alerts: [] }; });
	},

	renderBox: function(title, lines, logType) {
		var self = this;
		var text = (lines && lines.length) ? lines.join('\n') : _('No log entries yet.');
		return E('div', { 'class': 'cbi-section', 'style': 'padding:14px 16px;margin-bottom:16px;' }, [
			E('div', { 'style': 'display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;' }, [
				E('h3', { 'style': 'margin:0;' }, title + ' (' + (lines ? lines.length : 0) + ')'),
				E('div', { 'style': 'display:flex;gap:6px;' }, [
					E('button', {
						'class': 'cbi-button cbi-button-action',
						'click': function() { self.refreshLogs(); }
					}, _('Refresh')),
					E('button', {
						'class': 'cbi-button cbi-button-reset',
						'click': function() {
							if (!confirm(_('Clear %s?').format(title)))
								return;
							callClearLogs(logType).then(function() { self.refreshLogs(); });
						}
					}, _('Clear'))
				])
			]),
			E('pre', {
				'style': 'max-height:320px;overflow:auto;padding:10px;border:1px solid rgba(128,128,128,0.25);border-radius:4px;font-size:12px;line-height:1.5;margin:0;white-space:pre-wrap;'
			}, text)
		]);
	},

	refreshLogs: function() {
		var self = this;
		return callGetLogs().then(function(data) {
			var el = document.getElementById('pdu-logs-root');
			if (el) {
				dom.content(el, [
					self.renderBox(_('Alert Log'), data.alerts || [], 'alerts'),
					self.renderBox(_('Operation Log'), data.ops || [], 'ops')
				]);
			}
		});
	},

	render: function(data) {
		var self = this;
		return E('div', {}, [
			E('div', { 'style': 'display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;' }, [
				E('h2', { 'style': 'margin:0;' }, _('Operation & Alert Logs')),
				E('button', {
					'class': 'cbi-button cbi-button-apply',
					'click': function() {
						callTestNotify().then(function() {
							ui.addNotification(null, E('p', _('Test alert recorded and dispatched.')));
							self.refreshLogs();
						});
					}
				}, _('Send Test Alert'))
			]),
			E('div', { 'id': 'pdu-logs-root' }, [
				this.renderBox(_('Alert Log'), (data && data.alerts) || [], 'alerts'),
				this.renderBox(_('Operation Log'), (data && data.ops) || [], 'ops')
			])
		]);
	}
});
