'use strict';
'require view';
'require form';
'require rpc';
'require ui';
'require uci';

var callTestNotify = rpc.declare({
	object: 'open_pdu',
	method: 'test_notify'
});

return view.extend({
	load: function() {
		return uci.load('open_pdu');
	},

	render: function() {
		var m, s, o;

		m = new form.Map('open_pdu', _('Monitoring & External Integrations'),
			_('Connect this Smart PDU to Home Assistant (MQTT), Webhook/Telegram alerts, SNMP monitoring, or external Modbus TCP clients.'));

		/* 1. MQTT & Home Assistant */
		s = m.section(form.NamedSection, 'mqtt', 'mqtt', _('MQTT & Home Assistant Discovery'));
		s.anonymous = false;

		o = s.option(form.Flag, 'enabled', _('Enable MQTT Bridge'));
		o.default = '0';

		o = s.option(form.Value, 'host', _('Broker Host'));
		o.placeholder = '192.168.1.10';

		o = s.option(form.Value, 'port', _('Broker Port'));
		o.datatype = 'port';
		o.default = '1883';

		o = s.option(form.Value, 'username', _('Username'));
		o = s.option(form.Value, 'password', _('Password'));
		o.password = true;

		o = s.option(form.Value, 'topic_prefix', _('Topic Prefix'));
		o.default = 'openwrt/pdu';

		o = s.option(form.Value, 'interval', _('Publish Interval (s)'));
		o.datatype = 'range(2,300)';
		o.default = '5';

		o = s.option(form.Flag, 'ha_discovery', _('Enable Home Assistant Auto-Discovery'));
		o.default = '1';

		/* 2. Webhook / Telegram Alerts */
		s = m.section(form.NamedSection, 'webhook', 'webhook', _('Webhook & Telegram Alert Notifications'));
		s.anonymous = false;

		o = s.option(form.Flag, 'enabled', _('Enable Webhook Alerts'));
		o.default = '0';

		o = s.option(form.ListValue, 'type', _('Notification Type'));
		o.value('generic', _('Generic JSON Webhook'));
		o.value('telegram', _('Telegram Bot'));
		o.value('wecom', _('WeCom (Enterprise WeChat)'));
		o.value('dingtalk', _('DingTalk Robot'));
		o.value('feishu', _('Feishu / Lark Robot'));
		o.default = 'generic';

		o = s.option(form.Value, 'url', _('Webhook URL / Telegram API Base'));
		o.placeholder = 'https://...';

		o = s.option(form.Value, 'tg_token', _('Telegram Bot Token'));
		o.depends('type', 'telegram');
		o.password = true;

		o = s.option(form.Value, 'tg_chat_id', _('Telegram Chat ID'));
		o.depends('type', 'telegram');

		o = s.option(form.Button, '_test_notify', _('Send Test Alert'));
		o.inputtitle = _('Send Test Alert');
		o.inputstyle = 'action';
		o.onclick = function() {
			return callTestNotify().then(function() {
				ui.addNotification(null, E('p', _('Test alert queued and logged.')));
			});
		};

		/* 3. SNMP & SNMP Trap */
		s = m.section(form.NamedSection, 'snmp', 'snmp', _('SNMP & SNMP Trap'));
		s.anonymous = false;

		o = s.option(form.Flag, 'enabled', _('Expose PDU Metrics via snmpd extend'));
		o.default = '0';

		o = s.option(form.Value, 'community', _('SNMP Community'));
		o.default = 'public';

		o = s.option(form.Flag, 'trap_enabled', _('Send SNMP v2c Trap on Alert'));
		o.default = '0';

		o = s.option(form.Value, 'trap_host', _('SNMP Trap Receiver (host:port)'));
		o.placeholder = '192.168.1.50:162';

		/* 4. External Modbus TCP Slave */
		s = m.section(form.NamedSection, 'ext_modbus', 'ext_modbus', _('External Modbus TCP Slave'),
			_('Expose read-only Input Registers (0..199) and writable Coils (0..N-1) over Modbus TCP for DCIM / SCADA / Zabbix polling.'));
		s.anonymous = false;

		o = s.option(form.Flag, 'tcp_enabled', _('Enable Modbus TCP Server'));
		o.default = '0';

		o = s.option(form.Value, 'tcp_port', _('TCP Port'));
		o.datatype = 'port';
		o.default = '502';

		return m.render();
	}
});
