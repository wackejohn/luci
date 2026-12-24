'use strict';
'require view';
'require form';
'require uci';

return view.extend({
	load: function() {
		return uci.load('open_pdu');
	},

	render: function() {
		var m, s, o;

		m = new form.Map('open_pdu', _('Automation & Triggers'),
			_('Configure outlet groups, scheduled timers, ping watchdog auto-reboot, and threshold/IO linkage rules. Target format: "slave:line" (e.g. 1:2), "group:<id>", or "all".'));

		/* 1. Device Groups */
		s = m.section(form.TableSection, 'group', _('Outlet Groups'),
			_('Group outlets across boards for one-click batch control or automation targets.'));
		s.addremove = true;
		s.anonymous = false;

		o = s.option(form.Value, 'name', _('Group Name'));
		o.rmempty = false;

		o = s.option(form.Value, 'outlets', _('Member Outlets (slave:line)'));
		o.placeholder = '1:1 1:2 2:1';
		o.rmempty = false;

		/* 2. Scheduled Timers */
		s = m.section(form.TableSection, 'timer_rule', _('Scheduled Timers'),
			_('Run ON/OFF/Reset automatically at specified time and weekdays (0=Sun..6=Sat, * = Every day).'));
		s.addremove = true;
		s.anonymous = true;

		o = s.option(form.Flag, 'enabled', _('Enabled'));
		o.default = '1';

		o = s.option(form.Value, 'name', _('Rule Name'));
		o.placeholder = 'Night Power Off';

		o = s.option(form.Value, 'days', _('Days (0-6 or *)'));
		o.default = '*';
		o.placeholder = '* or 12345';

		o = s.option(form.Value, 'time', _('Time (HH:MM)'));
		o.placeholder = '03:00';
		o.rmempty = false;

		o = s.option(form.Value, 'target', _('Target'));
		o.placeholder = '1:2 or group:core or all';
		o.rmempty = false;

		o = s.option(form.ListValue, 'action', _('Action'));
		o.value('on', _('Turn ON'));
		o.value('off', _('Turn OFF'));
		o.value('reset', _('Reset'));
		o.default = 'reset';

		/* 3. Ping Watchdog */
		s = m.section(form.TableSection, 'ping_rule', _('Ping Watchdog'),
			_('Monitor a host by ICMP ping and automatically power-cycle or switch the target outlet after consecutive failures.'));
		s.addremove = true;
		s.anonymous = true;

		o = s.option(form.Flag, 'enabled', _('Enabled'));
		o.default = '1';

		o = s.option(form.Value, 'name', _('Rule Name'));
		o.placeholder = 'Main Router Watchdog';

		o = s.option(form.Value, 'host', _('Target IP / Host'));
		o.placeholder = '192.168.11.1';
		o.rmempty = false;

		o = s.option(form.Value, 'interval', _('Check Interval (s)'));
		o.datatype = 'range(5,3600)';
		o.default = '30';

		o = s.option(form.Value, 'fail_threshold', _('Fail Count'));
		o.datatype = 'range(1,20)';
		o.default = '3';

		o = s.option(form.Value, 'cooldown', _('Cooldown (s)'));
		o.datatype = 'range(30,86400)';
		o.default = '300';

		o = s.option(form.Value, 'target', _('Target Outlet'));
		o.placeholder = '1:2';
		o.rmempty = false;

		o = s.option(form.ListValue, 'action', _('Action'));
		o.value('reset', _('Reset'));
		o.value('off', _('Turn OFF'));
		o.value('on', _('Turn ON'));
		o.default = 'reset';

		/* 4. Threshold & IO Linkage */
		s = m.section(form.TableSection, 'threshold_rule', _('Threshold & IO Linkage Rules'),
			_('Automatically trigger alarms or cut/switch outlets when power, current, voltage, temperature, or dry-contact IO hits a threshold.'));
		s.addremove = true;
		s.anonymous = true;

		o = s.option(form.Flag, 'enabled', _('Enabled'));
		o.default = '1';

		o = s.option(form.Value, 'name', _('Rule Name'));
		o.placeholder = 'Overload Shed';

		o = s.option(form.ListValue, 'metric', _('Metric'));
		o.value('total_power', _('Total Power >= (W)'));
		o.value('total_current', _('Total Current >= (A)'));
		o.value('voltage_high', _('Voltage >= (V)'));
		o.value('voltage_low', _('Voltage <= (V)'));
		o.value('temp', _('Temperature >= (°C)'));
		o.value('io', _('Digital IO == (0/1)'));
		o.default = 'total_power';

		o = s.option(form.Value, 'channel', _('Channel (Temp/IO)'));
		o.datatype = 'range(1,8)';
		o.default = '1';

		o = s.option(form.Value, 'value', _('Threshold Value'));
		o.datatype = 'ufloat';
		o.placeholder = '2500';
		o.rmempty = false;

		o = s.option(form.Value, 'target', _('Target'));
		o.placeholder = '1:4 or group:noncrit or all';

		o = s.option(form.ListValue, 'action', _('Action'));
		o.value('alarm_only', _('Alarm Only'));
		o.value('off', _('Turn OFF'));
		o.value('on', _('Turn ON'));
		o.value('reset', _('Reset'));
		o.default = 'alarm_only';

		o = s.option(form.Value, 'cooldown', _('Cooldown (s)'));
		o.datatype = 'range(10,86400)';
		o.default = '120';

		return m.render();
	}
});
