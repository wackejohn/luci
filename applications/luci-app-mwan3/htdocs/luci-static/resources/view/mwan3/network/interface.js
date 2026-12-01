'use strict';
'require form';
'require fs';
'require view';
'require uci';
'require ui';
'require mwan3.dualstack as dualstack';
'require mwan3.ipmath as ipmath';
'require mwan3.validators as validators';

var SHARED_V6_OPTS = [
	'isp', 'isp_priority', 'initial_state', 'track_method', 'httping_ssl',
	'reliability', 'count', 'size', 'max_ttl', 'check_quality',
	'failure_latency', 'failure_loss', 'recovery_latency', 'recovery_loss',
	'timeout', 'interval', 'failure_interval', 'keep_failure_interval',
	'recovery_interval', 'down', 'up', 'flush_conntrack'
];

function syncSharedToV6(v4name, v6name) {
	SHARED_V6_OPTS.forEach(function(opt) {
		var val = uci.get('mwan3', v4name, opt);
		if (val != null && val !== '')
			uci.set('mwan3', v6name, opt, val);
	});
}

return view.extend({
	load: function() {
		return Promise.all([
			L.resolveDefault(fs.stat('/usr/bin/httping'), {}),
			L.resolveDefault(fs.stat('/usr/bin/nping'), {}),
			L.resolveDefault(fs.stat('/usr/bin/arping'), {}),
			uci.load('network'),
			uci.load('mwan3')
		]);
	},

	render: function (stats) {
		let m, s, o;
		var showSplit = localStorage.getItem('mwan3.splitIpv6Ifaces') === '1';

		m = new form.Map('mwan3', _('MultiWAN Manager - Interfaces'),
			_('Mwan3 requires that all interfaces have a unique metric configured in /etc/config/network.') + '<br />' +
			_('Names must match the interface name found in /etc/config/network.') + '<br />' +
			_('Names may contain characters A-Z, a-z, 0-9, _ and no spaces-') + '<br />' +
			_('Interfaces may not share the same name as configured members, policies or rules.'));

		s = m.section(form.GridSection, 'interface');
		s.addremove = true;
		s.anonymous = false;
		s.nodescriptions = true;

		s.cfgsections = function() {
			var all = form.GridSection.prototype.cfgsections.apply(this, arguments);
			if (showSplit) return all;
			var pairs = dualstack.getUciPairs();
			return all.filter(function(name) { return !pairs.v6ToV4[name]; });
		};

		var origHandleRemove = s.handleRemove;
		s.handleRemove = function(section_id, ev) {
			if (!showSplit) {
				var pairs = dualstack.getUciPairs();
				var v6 = pairs.v4ToV6[section_id];
				if (v6) uci.remove('mwan3', v6);
			}
			return origHandleRemove.apply(this, arguments);
		};

		s.tab('general', _('General Settings'));
		s.tab('ipv6', _('IPv6 Settings'));
		s.tab('tracking', _('Tracking Settings'));
		s.tab('reliability', _('Reliability Settings'));

		/* This name length error check can likely be removed when mwan3 migrates to nftables */
		s.renderSectionAdd = function(extra_class) {
			var el = form.GridSection.prototype.renderSectionAdd.apply(this, arguments),
				nameEl = el.querySelector('.cbi-section-create-name');
			ui.addValidator(nameEl, 'uciname', true, function(v) {
				if (validators.sectionNameInUse(v))
					return _('Interfaces may not share the same name as configured members, policies or rules.');
				if (v.length > 15) return _('Name length shall not exceed 15 characters');
				return true;
			}, 'blur', 'keyup');
			return el;
		};

		/* The 1:1 translation options are gated on the globals ipv6_routing
		   option, which no dependency can reach from this view, and one of them
		   is a family of options named after the other interface sections, so
		   they are built per row here rather than declared statically. uci.get
		   reads staged values, so turning the global on and saving reveals them
		   without an apply. With it off they are never declared, so a modal
		   save cannot strip a stored translation configuration. */

		s.addModalOptions = function(modalSection, section_id) {
			var curFam = uci.get('mwan3', section_id, 'family') || 'ipv4';
			var isDualHost = (!showSplit && curFam === 'ipv4' && !section_id.endsWith('_6') && !!uci.get('mwan3', section_id + '_6'));
			var v6name = section_id + '_6';

			if (isDualHost) {
				var v6en = modalSection.taboption('ipv6', form.Flag, '_v6_enabled',
					_('Enable IPv6 (%s)').format(v6name),
					_('Manage companion IPv6 interface %s together with %s. Shared tracking and ISP parameters are synced automatically.').format(v6name, section_id));
				v6en.rmempty = false;
				v6en.cfgvalue = function() {
					return uci.get('mwan3', v6name, 'enabled') === '1' ? '1' : '0';
				};
				v6en.write = function(sid, val) {
					var exists = !!uci.get('mwan3', v6name);
					if (val === '1') {
						if (!exists) {
							uci.add('mwan3', 'interface', v6name);
							uci.set('mwan3', v6name, 'family', 'ipv6');
						}
						uci.set('mwan3', v6name, 'enabled', '1');
						syncSharedToV6(sid, v6name);
					} else if (exists) {
						uci.set('mwan3', v6name, 'enabled', '0');
					}
				};

				var v6trk = modalSection.taboption('ipv6', form.DynamicList, '_v6_track_ip',
					_('IPv6 Tracking hostname or IP address'),
					_('Tracking targets for companion interface %s').format(v6name));
				v6trk.datatype = 'host';
				v6trk.depends('_v6_enabled', '1');
				v6trk.cfgvalue = function() {
					return uci.get('mwan3', v6name, 'track_ip') || [];
				};
				v6trk.write = function(sid, val) {
					if (!uci.get('mwan3', v6name)) return;
					if (val && val.length)
						uci.set('mwan3', v6name, 'track_ip', val);
					else
						uci.unset('mwan3', v6name, 'track_ip');
				};
				v6trk.remove = function() {
					if (uci.get('mwan3', v6name))
						uci.unset('mwan3', v6name, 'track_ip');
				};

				var v6snat = modalSection.taboption('ipv6', form.Value, '_v6_snat6', _('IPv6 SNAT'),
					_('Source-NAT router-originated IPv6 traffic on %s (0/blank = off, 1 = primary GUA, or literal IPv6).').format(v6name));
				v6snat.placeholder = '0';
				v6snat.rmempty = true;
				v6snat.depends('_v6_enabled', '1');
				v6snat.cfgvalue = function() {
					return uci.get('mwan3', v6name, 'snat6') || '';
				};
				v6snat.write = function(sid, val) {
					if (!uci.get('mwan3', v6name)) return;
					if (val && val.length) uci.set('mwan3', v6name, 'snat6', val);
					else uci.unset('mwan3', v6name, 'snat6');
				};
				v6snat.remove = function() {
					if (uci.get('mwan3', v6name)) uci.unset('mwan3', v6name, 'snat6');
				};

				if (uci.get('mwan3', 'globals', 'ipv6_routing') === 'on') {
					var v6pool = modalSection.taboption('ipv6', form.Value, '_v6_translate_pool',
						_('1:1 translation pool'),
						_('NPTv6 prefix translation pool for %s (auto or /1-/64 prefix; blank = masquerade fallback).').format(v6name));
					v6pool.value('auto');
					v6pool.depends('_v6_enabled', '1');
					v6pool.cfgvalue = function() {
						return uci.get('mwan3', v6name, 'ipv6_translate_pool') || '';
					};
					v6pool.validate = function(sid, value) {
						if (!value || value.length === 0 || value === 'auto') return true;
						if (!validators.ipv6Cidr(value, 1, 64))
							return _('Enter auto or an IPv6 prefix with a length between /1 and /64');
						return true;
					};
					v6pool.write = function(sid, val) {
						if (!uci.get('mwan3', v6name)) return;
						if (val && val.length) uci.set('mwan3', v6name, 'ipv6_translate_pool', val);
						else uci.unset('mwan3', v6name, 'ipv6_translate_pool');
					};
					v6pool.remove = function() {
						if (uci.get('mwan3', v6name)) uci.unset('mwan3', v6name, 'ipv6_translate_pool');
					};

					var v6ula = modalSection.taboption('ipv6', form.DynamicList, '_v6_translate_ula',
						_('ULA segments to carry'));
					v6ula.value('auto');
					v6ula.depends({ _v6_enabled: '1', _v6_translate_pool: /^./ });
					v6ula.cfgvalue = function() {
						return uci.get('mwan3', v6name, 'ipv6_translate_ula') || [];
					};
					v6ula.write = function(sid, val) {
						if (!uci.get('mwan3', v6name)) return;
						if (val && val.length) uci.set('mwan3', v6name, 'ipv6_translate_ula', val);
						else uci.unset('mwan3', v6name, 'ipv6_translate_ula');
					};
					v6ula.remove = function() {
						if (uci.get('mwan3', v6name)) uci.unset('mwan3', v6name, 'ipv6_translate_ula');
					};
				}
				return;
			}

			if (uci.get('mwan3', 'globals', 'ipv6_routing') !== 'on')
				return;

			var o = modalSection.taboption('ipv6', form.Value, 'ipv6_translate_pool',
				_('1:1 translation pool'),
				_('Carry the traffic of the other IPv6 WANs on this interface by 1:1 prefix translation, giving each carried LAN segment its own stable target prefix. Enter auto to carve the targets out of this interface\'s own delegation, or a prefix routed to this interface to carve out of that instead. Leave blank to carry foreign traffic by masquerade.'));
			o.depends('family', 'ipv6');
			o.depends('family', 'both');
			o.value('auto');
			o.validate = function(section_id, value) {
				if (!value || value.length === 0 || value === 'auto')
					return true;
				if (!validators.ipv6Cidr(value, 1, 64))
					return _('Enter auto or an IPv6 prefix with a length between /1 and /64');
				return true;
			};

			uci.sections('mwan3', 'interface').forEach(function(section) {
				var name = section['.name'];

				if (name === section_id || section.family !== 'ipv6')
					return;

				o = modalSection.taboption('ipv6', form.DynamicList, 'ipv6_translate_prefix_' + name,
					_('Translation override for %s').format(name),
					_('Map the delegated prefixes of %s onto target prefixes of your own choosing, preserving their internal subnet layout and taking precedence over the pool carve for that WAN. Entries pair positionally with its delegated prefixes, and each target must be at least as large as the delegation it maps.').format(name));
				o.depends('family', 'ipv6');
				o.validate = function(section_id, value) {
					if (!value || value.length === 0)
						return true;
					if (!validators.ipv6Cidr(value, 1, 64))
						return _('Enter an IPv6 prefix with a length between /1 and /64');
					return true;
				};
			});

			o = modalSection.taboption('ipv6', form.DynamicList, 'ipv6_translate_ula',
				_('ULA segments to carry'),
				_('Carry ULA addressed LAN segments by 1:1 translation as well, which the delegated prefixes never cover. Enter auto to carry every ULA segment the router assigns or has delegated downstream, or a ULA prefix to name one directly, such as a segment behind a downstream router.'));
			o.depends({ family: 'ipv6', ipv6_translate_pool: /^./ });
			o.depends({ family: 'both', ipv6_translate_pool: /^./ });
			o.value('auto');
			o.validate = function(section_id, value) {
				if (!value || value.length === 0 || value === 'auto')
					return true;
				if (!validators.ipv6Cidr(value, 1, 64))
					return _('Enter auto or an IPv6 prefix with a length between /1 and /64');
				if (!ipmath.ipv6CidrContains('fc00::/7', value))
					return _('A carried ULA segment must lie inside fc00::/7');
				return true;
			};
		};

		o = s.taboption('general', form.Flag, 'enabled', _('Enabled'));
		o.default = false;
		o.write = function(section_id, val) {
			uci.set('mwan3', section_id, 'enabled', val);
			if (!showSplit) {
				var pairs = dualstack.getUciPairs();
				var v6 = pairs.v4ToV6[section_id];
				if (v6) {
					uci.set('mwan3', v6, 'enabled', val);
					if (val === '1') syncSharedToV6(section_id, v6);
				}
			}
		};

		o = s.taboption('general', form.DummyValue, '_stack', _('Stack'));
		o.modalonly = false;
		o.textvalue = function(section_id) {
			var fam = uci.get('mwan3', section_id, 'family') || 'ipv4';
			if (fam === 'both') {
				var v6en = uci.get('mwan3', section_id, 'ipv6_enabled');
				return (v6en === '0') ? 'IPv4 (' + _('IPv6 disabled') + ')' : 'IPv4 + IPv6';
			}
			if (!showSplit && fam === 'ipv4' && !section_id.endsWith('_6')) {
				var v6 = section_id + '_6';
				if (uci.get('mwan3', v6)) {
					return uci.get('mwan3', v6, 'enabled') === '1'
						? 'IPv4 + IPv6'
						: 'IPv4 (' + _('IPv6 disabled') + ')';
				}
			}
			return fam === 'ipv6' ? 'IPv6' : 'IPv4';
		};

		o = s.taboption('general', form.ListValue, 'initial_state', _('Initial state'),
			_('Expect interface state on up event'));
		o.default = 'online';
		o.value('online', _('Online'));
		o.value('offline', _('Offline'));
		o.modalonly = true;

		o = s.taboption('general', form.ListValue, 'family', _('Internet Protocol'));
		o.default = 'ipv4';
		o.value('both', _('IPv4 + IPv6 (Dual-Stack)'));
		o.value('ipv4', _('IPv4'));
		o.value('ipv6', _('IPv6'));
		o.modalonly = true;

		o = s.taboption('ipv6', form.Flag, 'ipv6_enabled', _('Enable IPv6'),
			_('Enable or disable the IPv6 side of this dual-stack interface independently.'));
		o.depends('family', 'both');
		o.default = '1';
		o.rmempty = false;
		o.modalonly = true;

		o = s.taboption('ipv6', form.Value, 'ipv6_interface', _('IPv6 network interface'),
			_('Name of the IPv6 interface in /etc/config/network (defaults to <name>_6).'));
		o.depends('family', 'both');
		o.rmempty = true;
		o.modalonly = true;

		o = s.taboption('ipv6', form.DynamicList, 'track_ip6', _('IPv6 Tracking hostname or IP address'),
			_('IPv6 targets pinged to monitor IPv6 connectivity on this dual-stack interface.'));
		o.depends('family', 'both');
		o.datatype = 'host';
		o.modalonly = true;

		o = s.taboption('general', form.ListValue, 'isp', _('ISP'),
			_('ISP group used for mwan3-driven Unbound DNS failover and ISP nftset management'));
		o.value('', _('-- None --'));
		o.value('chinatelecom', _('China Telecom (chinatelecom)'));
		o.value('chinaunicom', _('China Unicom (chinaunicom)'));
		o.value('chinamobile', _('China Mobile (chinamobile)'));
		o.value('chinabroadnet', _('China Broadnet (chinabroadnet)'));
		o.value('lte', _('4G/LTE (lte)'));
		o.rmempty = true;
		o.optional = true;

		o = s.taboption('general', form.Value, 'isp_priority', _('ISP Priority'),
			_('Lower number means higher priority for default DNS (defaults: chinatelecom=1, chinaunicom=2, chinamobile=3, chinabroadnet=4, lte=5)'));
		o.datatype = 'uinteger';
		o.rmempty = true;
		o.modalonly = true;

		o = s.taboption('tracking', form.Flag, 'track_gateway', _('Track gateway'),
			_('Automatically track the next hop peer. Applies only to point to point connections.'));
		o.depends('family', 'ipv4');
		o.depends('family', 'both');
		o.default = '0';
		o.modalonly = true;

		o = s.taboption('ipv6', form.Value, 'snat6', _('IPv6 SNAT'),
			_('Source-NAT mwan3-rerouted router-originated IPv6 traffic egressing this interface. ' +
			  'Leave blank or set to 0 to disable (default). Set to 1 to SNAT to the interface\'s primary global address. ' +
			  'Set to a literal IPv6 address to SNAT to that address (e.g. NPTv6-style fixed source). ' +
			  'Default is off because RFC 6724 source-address selection and SADR routing can solve the same ' +
			  'problem without translation, and NAT66 is harmful in PA/ULA designs.'));
		o.depends('family', 'ipv6');
		o.depends('family', 'both');
		o.placeholder = '0';
		o.rmempty = true;
		o.modalonly = true;

		o = s.taboption('tracking', form.DynamicList, 'track_ip', _('Tracking hostname or IP address'),
			_('This hostname or IP address will be pinged to determine if the link is up or down. Leave blank to assume interface is always online'));
		o.datatype = 'host';
		o.modalonly = true;

		o = s.taboption('tracking', form.ListValue, 'track_method', _('Tracking method'));
		o.default = 'ping';
		o.value('ping');
		if (stats[0].type === 'file') {
			o.value('httping');
		}
		if (stats[1].type === 'file') {
			o.value('nping-tcp');
			o.value('nping-udp');
			o.value('nping-icmp');
			o.value('nping-arp');
		}
		if (stats[2].type === 'file') {
			o.value('arping');
		}

		o = s.taboption('tracking', form.Flag, 'httping_ssl', _('Enable ssl tracking'),
			_('Enables https tracking on ssl port 443'));
		o.depends('track_method', 'httping');
		o.rmempty = false;
		o.modalonly = true;

		o = s.taboption('reliability', form.Value, 'reliability', _('Tracking reliability'),
			_('Acceptable values: 1-100. This many Tracking IP addresses must respond for the link to be deemed up'));
		o.datatype = 'range(1, 100)';
		o.default = '1';

		o = s.taboption('tracking', form.ListValue, 'count', _('Ping count'));
		o.default = '1';
		o.value('1');
		o.value('2');
		o.value('3');
		o.value('4');
		o.value('5');
		o.modalonly = true;

		o = s.taboption('tracking', form.Value, 'size', _('Ping size'));
		o.default = '56';
		o.depends('track_method', 'ping');
		o.value('8');
		o.value('24');
		o.value('56');
		o.value('120');
		o.value('248');
		o.value('504');
		o.value('1016');
		o.value('1472');
		o.value('2040');
		o.datatype = 'range(1, 65507)';
		o.modalonly = true;

		o =s.taboption('tracking', form.Value, 'max_ttl', _('Max TTL'));
		o.default = '60';
		o.depends('track_method', 'ping');
		o.value('10');
		o.value('20');
		o.value('30');
		o.value('40');
		o.value('50');
		o.value('60');
		o.value('70');
		o.datatype = 'range(1, 255)';
		o.modalonly = true;

		o = s.taboption('reliability', form.Flag, 'check_quality', _('Check link quality'));
		o.depends('track_method', 'ping');
		o.default = false;
		o.modalonly = true;

		o = s.taboption('reliability', form.Value, 'failure_latency', _('Failure latency [ms]'));
		o.depends('check_quality', '1');
		o.default = '1000';
		o.value('25');
		o.value('50');
		o.value('75');
		o.value('100');
		o.value('150');
		o.value('200');
		o.value('250');
		o.value('300');
		o.modalonly = true;

		o = s.taboption('reliability', form.Value, 'failure_loss', _('Failure packet loss [%]'));
		o.depends('check_quality', '1');
		o.default = '40';
		o.value('2');
		o.value('5');
		o.value('10');
		o.value('20');
		o.value('25');
		o.modalonly = true;

		o = s.taboption('reliability', form.Value, 'recovery_latency', _('Recovery latency [ms]'));
		o.depends('check_quality', '1');
		o.default = '500';
		o.value('25');
		o.value('50');
		o.value('75');
		o.value('100');
		o.value('150');
		o.value('200');
		o.value('250');
		o.value('300');
		o.modalonly = true;

		o = s.taboption('reliability', form.Value, 'recovery_loss', _('Recovery packet loss [%]'));
		o.depends('check_quality', '1');
		o.default = '10';
		o.value('2');
		o.value('5');
		o.value('10');
		o.value('20');
		o.value('25');
		o.modalonly = true;

		o = s.taboption('tracking', form.ListValue, "timeout", _("Ping timeout"));
		o.default = '4';
		o.value('1', _('%d second').format('1'));
		for (var i = 2; i <= 10; i++)
			o.value(String(i), _('%d seconds').format(i));
		o.modalonly = true;

		o = s.taboption('tracking', form.ListValue, 'interval', _('Ping interval'));
		o.default = '10';
		o.value('1', _('%d second').format('1'));
		o.value('3', _('%d seconds').format('3'));
		o.value('5', _('%d seconds').format('5'));
		o.value('10', _('%d seconds').format('10'));
		o.value('20', _('%d seconds').format('20'));
		o.value('30', _('%d seconds').format('30'));
		o.value('60', _('%d minute').format('1'));
		o.value('300', _('%d minutes').format('5'));
		o.value('600', _('%d minutes').format('10'));
		o.value('900', _('%d minutes').format('15'));
		o.value('1800', _('%d minutes').format('30'));
		o.value('3600', _('%d hour').format('1'));

		o = s.taboption('tracking', form.Value, 'failure_interval', _('Failure interval'),
			_('Ping interval during failure detection'));
		o.default = '5';
		o.value('1', _('%d second').format('1'));
		o.value('3', _('%d seconds').format('3'));
		o.value('5', _('%d seconds').format('5'));
		o.value('10', _('%d seconds').format('10'));
		o.value('20', _('%d seconds').format('20'));
		o.value('30', _('%d seconds').format('30'));
		o.value('60', _('%d minute').format('1'));
		o.value('300', _('%d minutes').format('5'));
		o.value('600', _('%d minutes').format('10'));
		o.value('900', _('%d minutes').format('15'));
		o.value('1800', _('%d minutes').format('30'));
		o.value('3600', _('%d hour').format('1'));
		o.modalonly = true;

		o = s.taboption('tracking', form.Flag, 'keep_failure_interval', _('Keep failure interval'),
			_('Keep ping failure interval during failure state'));
		o.default = false;
		o.modalonly = true;

		o = s.taboption('tracking', form.Value, 'recovery_interval', _('Recovery interval'),
			_('Ping interval during failure recovering'));
		o.default = '5';
		o.value('1', _('%d second').format('1'));
		o.value('3', _('%d seconds').format('3'));
		o.value('5', _('%d seconds').format('5'));
		o.value('10', _('%d seconds').format('10'));
		o.value('20', _('%d seconds').format('20'));
		o.value('30', _('%d seconds').format('30'));
		o.value('60', _('%d minute').format('1'));
		o.value('300', _('%d minutes').format('5'));
		o.value('600', _('%d minutes').format('10'));
		o.value('900', _('%d minutes').format('15'));
		o.value('1800', _('%d minutes').format('30'));
		o.value('3600', _('%d hour').format('1'));
		o.modalonly = true;

		o = s.taboption('reliability', form.ListValue, 'down', _('Interface down'),
			_('Interface will be deemed down after this many failed ping tests'));
		o.default = '5';
		o.value('1');
		o.value('2');
		o.value('3');
		o.value('4');
		o.value('5');
		o.value('6');
		o.value('7');
		o.value('8');
		o.value('9');
		o.value('10');

		o = s.taboption('reliability', form.ListValue, 'up', _('Interface up'),
			_('Downed interface will be deemed up after this many successful ping tests'));
		o.default = "5";
		o.value('1');
		o.value('2');
		o.value('3');
		o.value('4');
		o.value('5');
		o.value('6');
		o.value('7');
		o.value('8');
		o.value('9');
		o.value('10');

		o = s.taboption('general', form.DynamicList, 'flush_conntrack', _('Flush conntrack table'),
			_('Flush the entire global conntrack table on selected events. Per-interface conntrack entries are already flushed automatically on ifdown.'));
		o.value('ifup', _('ifup (netifd)'));
		o.value('ifdown', _('ifdown (netifd)'));
		o.value('connected', _('connected (mwan3)'));
		o.value('disconnected', _('disconnected (mwan3)'));
		o.modalonly = true;

		o = s.taboption('general', form.DummyValue, 'metric', _('Metric'),
			_('This displays the metric assigned to this interface in /etc/config/network'));
		o.rawhtml = true;
		o.cfgvalue = function(sid) {
			var metric = uci.get('network', sid, 'metric');
			var fam = uci.get('mwan3', sid, 'family') || 'ipv4';
			var v6net = (fam === 'both') ? (uci.get('mwan3', sid, 'ipv6_interface') || (sid + '_6')) :
				(!showSplit && !sid.endsWith('_6') && uci.get('mwan3', sid + '_6') ? (sid + '_6') : null);
			if (v6net) {
				var m6 = uci.get('network', v6net, 'metric');
				if (metric && m6)
					return metric + ' / ' + m6;
			}
			if (metric)
				return metric;
			else
				return _('No interface metric set!');
		}

		return m.render().then(function(node) {
			var cb = E('input', {
				'type': 'checkbox',
				'id': 'pref_split_ipv6_ifaces',
				'change': function() {
					localStorage.setItem('mwan3.splitIpv6Ifaces', this.checked ? '1' : '0');
					window.location.reload();
				}
			});
			cb.checked = showSplit;

			var toolbar = E('div', { 'class': 'mwan3-pb-toolbar', 'style': 'margin-bottom:8px;' }, [
				E('label', { 'for': 'pref_split_ipv6_ifaces', 'class': 'mwan3-pb-pref', 'style': 'display:inline-flex;align-items:center;gap:6px;cursor:pointer;' },
					[ cb, _('Show separate IPv6 (_6) interfaces') ])
			]);

			var descr = node.querySelector('.cbi-map-descr');
			if (descr && descr.parentNode)
				descr.parentNode.insertBefore(toolbar, descr.nextSibling);
			else
				node.insertBefore(toolbar, node.firstChild);

			return node;
		});
	}
})
