'use strict';
'require view';
'require form';
'require uci';

return view.extend({
	load: function() {
		return uci.load('open_pdu').then(function() {
			if (!uci.get('open_pdu', 'lcd')) {
				uci.add('open_pdu', 'lcd', 'lcd');
				uci.set('open_pdu', 'lcd', 'enabled', '1');
				uci.set('open_pdu', 'lcd', 'language', 'zh');
				uci.set('open_pdu', 'lcd', 'rotation', '3');
				uci.set('open_pdu', 'lcd', 'refresh_interval', '2');
				uci.set('open_pdu', 'lcd', 'screen_timeout', '600');
			}
		});
	},

	render: function() {
		var m, s, o;

		m = new form.Map('open_pdu', _('Smart PDU Settings'),
			_('Configure Modbus RTU serial bus, alarm thresholds, relay boards, per-outlet timers, and front-panel ST7789V LCD.'));

		/* Global settings */
		s = m.section(form.NamedSection, 'main', 'global', _('General & Alarms'));
		s.anonymous = false;

		o = s.option(form.Value, 'device', _('Modbus Serial Device'));
		o.placeholder = '/dev/ttyS2';

		o = s.option(form.Value, 'baudrate', _('Baud Rate'));
		o.datatype = 'uinteger';
		o.placeholder = '9600';

		o = s.option(form.Value, 'poll_interval', _('Poll Interval (s)'));
		o.datatype = 'range(1,60)';
		o.placeholder = '2';

		o = s.option(form.Flag, 'buzzer_enabled', _('Enable Alarm Buzzer (GPIO 17)'));
		o.rmempty = false;

		o = s.option(form.Value, 'power_alarm_high', _('High Power Alarm (W)'));
		o.datatype = 'ufloat';
		o.placeholder = '3500.0';

		o = s.option(form.Value, 'current_alarm_high', _('High Current Alarm (A)'));
		o.datatype = 'ufloat';
		o.placeholder = '16.0';

		o = s.option(form.Value, 'temp_alarm_high', _('High Temperature Alarm (°C)'));
		o.datatype = 'ufloat';
		o.placeholder = '50.0';

		/* Front-panel ST7789V LCD (unified inside open_pdu so single form.Map saves cleanly) */
		s = m.section(form.NamedSection, 'lcd', 'lcd', _('Front-Panel ST7789V LCD'));
		s.anonymous = false;
		s.addremove = false;

		o = s.option(form.Flag, 'enabled', _('Enable LCD Display'));
		o.rmempty = false;

		o = s.option(form.ListValue, 'language', _('LCD Language'));
		o.value('zh', _('Chinese (中文)'));
		o.value('en', _('English'));
		o.rmempty = false;

		o = s.option(form.ListValue, 'rotation', _('Screen Rotation'));
		o.value('0', _('0 - Landscape 320x240'));
		o.value('1', _('1 - Portrait 240x320'));
		o.value('2', _('2 - Landscape 180° 320x240'));
		o.value('3', _('3 - Portrait 180° 240x320 (Default)'));
		o.rmempty = false;

		o = s.option(form.Value, 'refresh_interval', _('Refresh Interval (s)'));
		o.datatype = 'range(1,30)';
		o.placeholder = '2';

		o = s.option(form.Value, 'screen_timeout', _('Backlight Timeout (s, 0=Always On)'));
		o.datatype = 'uinteger';
		o.placeholder = '600';

		/* Relay Boards */
		s = m.section(form.TableSection, 'board', _('Relay & Metering Sub-Boards'));
		s.addremove = true;
		s.anonymous = false;

		o = s.option(form.Flag, 'enabled', _('Enabled'));
		o.rmempty = false;

		o = s.option(form.Value, 'slave', _('Modbus Slave ID'));
		o.datatype = 'range(1,247)';

		o = s.option(form.Value, 'name', _('Board Name'));

		o = s.option(form.ListValue, 'hw_type', _('Hardware Type'));
		o.value('2', _('Type 2 (4-outlet metering, YS-NT6835)'));
		o.value('1', _('Type 1 (8-outlet metering)'));
		o.rmempty = false;

		o = s.option(form.Value, 'lines', _('Outlets'));
		o.datatype = 'range(1,8)';

		/* Per-Outlet Names & Timers */
		s = m.section(form.TableSection, 'outlet', _('Outlet Names & Delay Timers'));
		s.addremove = true;
		s.anonymous = true;

		o = s.option(form.Value, 'board', _('Board Slave ID'));
		o.datatype = 'range(1,247)';

		o = s.option(form.Value, 'line', _('Outlet #'));
		o.datatype = 'range(1,8)';

		o = s.option(form.Value, 'name', _('Custom Name'));

		o = s.option(form.Value, 'reset_interval', _('Reset Interval (s)'));
		o.datatype = 'range(1,300)';
		o.placeholder = '5';

		o = s.option(form.Value, 'delay_interval', _('Delay Interval (s)'));
		o.datatype = 'range(1,3600)';
		o.placeholder = '5';

		return m.render();
	}
});
