'use strict';
'require view';
'require form';
'require uci';

return view.extend({
	load: function() {
		return Promise.all([
			uci.load('open_pdu'),
			uci.load('open_lcdspi').catch(function() {})
		]);
	},

	render: function() {
		var m, s, o;

		m = new form.Map('open_pdu', _('Smart PDU Settings'),
			_('Configure Modbus RTU serial bus, alarm thresholds, relay boards, and per-outlet names and delay intervals.'));

		/* Global settings */
		s = m.section(form.NamedSection, 'main', 'global', _('General & Alarms'));
		s.anonymous = false;

		o = s.option(form.Value, 'device', _('Modbus Serial Device'));
		o.default = '/dev/ttyS2';

		o = s.option(form.Value, 'baudrate', _('Baud Rate'));
		o.datatype = 'uinteger';
		o.default = '9600';

		o = s.option(form.Value, 'poll_interval', _('Poll Interval (s)'));
		o.datatype = 'range(1,60)';
		o.default = '2';

		o = s.option(form.Flag, 'buzzer_enabled', _('Enable Alarm Buzzer (GPIO 17)'));
		o.default = '1';

		o = s.option(form.Value, 'power_alarm_high', _('High Power Alarm (W)'));
		o.datatype = 'ufloat';
		o.default = '3500.0';

		o = s.option(form.Value, 'current_alarm_high', _('High Current Alarm (A)'));
		o.datatype = 'ufloat';
		o.default = '16.0';

		o = s.option(form.Value, 'temp_alarm_high', _('High Temperature Alarm (°C)'));
		o.datatype = 'ufloat';
		o.default = '50.0';

		/* Relay Boards */
		s = m.section(form.TableSection, 'board', _('Relay & Metering Sub-Boards'));
		s.addremove = true;
		s.anonymous = false;

		o = s.option(form.Flag, 'enabled', _('Enabled'));
		o.default = '1';

		o = s.option(form.Value, 'slave', _('Modbus Slave ID'));
		o.datatype = 'range(1,247)';

		o = s.option(form.Value, 'name', _('Board Name'));

		o = s.option(form.ListValue, 'hw_type', _('Hardware Type'));
		o.value('2', _('Type 2 (4-outlet metering, YS-NT6835)'));
		o.value('1', _('Type 1 (8-outlet metering)'));
		o.default = '2';

		o = s.option(form.Value, 'lines', _('Outlets'));
		o.datatype = 'range(1,8)';
		o.default = '4';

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
		o.placeholder = '10';

		/* Front-panel LCD settings */
		if (uci.get('open_lcdspi', 'lcd')) {
			var m2 = new form.Map('open_lcdspi', _('Front-Panel ST7789V LCD'));
			var s2 = m2.section(form.NamedSection, 'lcd', 'main');
			s2.anonymous = false;

			o = s2.option(form.Flag, 'enabled', _('Enable LCD Display'));
			o.default = '1';

			o = s2.option(form.ListValue, 'rotation', _('Screen Rotation'));
			o.value('0', _('0 - Landscape 320x240'));
			o.value('1', _('1 - Portrait 240x320'));
			o.value('2', _('2 - Landscape 180° 320x240'));
			o.value('3', _('3 - Portrait 180° 240x320 (Default)'));
			o.default = '3';

			o = s2.option(form.Value, 'refresh_interval', _('Refresh Interval (s)'));
			o.datatype = 'range(1,30)';
			o.default = '2';

			o = s2.option(form.Value, 'screen_timeout', _('Backlight Timeout (s, 0=Always On)'));
			o.datatype = 'uinteger';
			o.default = '600';

			return Promise.all([ m.render(), m2.render() ]);
		}

		return m.render();
	}
});
