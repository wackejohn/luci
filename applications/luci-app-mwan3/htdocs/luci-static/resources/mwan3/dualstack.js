'use strict';
'require baseclass';
'require uci';

/*
 * Dual-stack pairing helpers for luci-app-mwan3.
 * Pairs an IPv4 interface `<name>` with its companion IPv6 interface `<name>_6`
 * while keeping underlying mwan3 UCI sections 100% intact for independent
 * IPv4/IPv6 tracking, routing tables, and NPTv6 prefix translation.
 */
return baseclass.extend({
	/* Given a map of runtime status interfaces { name: statusObj },
	   group `<name>` (ipv4) + `<name>_6` (ipv6) into unified dual-stack entries. */
	groupRuntimeInterfaces: function(interfaces) {
		var keys = Object.keys(interfaces || {});
		var byName = {};
		keys.forEach(function(k) { byName[k] = interfaces[k]; });

		var consumed = {};
		var result = [];

		keys.forEach(function(k) {
			if (consumed[k]) return;

			var v6name = k + '_6';
			if (!k.endsWith('_6') && byName[v6name]) {
				consumed[k] = true;
				consumed[v6name] = true;
				result.push({
					name: k,
					dual: true,
					v4Name: k,
					v6Name: v6name,
					v4: byName[k],
					v6: byName[v6name]
				});
			} else if (k.endsWith('_6')) {
				var base = k.slice(0, -2);
				if (byName[base]) {
					consumed[base] = true;
					consumed[k] = true;
					result.push({
						name: base,
						dual: true,
						v4Name: base,
						v6Name: k,
						v4: byName[base],
						v6: byName[k]
					});
				} else {
					consumed[k] = true;
					result.push({ name: k, dual: false, family: 'ipv6', data: byName[k] });
				}
			} else {
				consumed[k] = true;
				result.push({ name: k, dual: false, family: 'ipv4', data: byName[k] });
			}
		});

		return result;
	},

	/* Return map of paired IPv6 interface names -> base IPv4 interface name from UCI. */
	getUciPairs: function() {
		var secs = uci.sections('mwan3', 'interface');
		var map = {};
		secs.forEach(function(s) { map[s['.name']] = s; });

		var v4ToV6 = {};
		var v6ToV4 = {};
		secs.forEach(function(s) {
			var name = s['.name'];
			var fam = s.family || 'ipv4';
			if (fam === 'ipv4' && !name.endsWith('_6')) {
				var c6 = name + '_6';
				if (map[c6] && (map[c6].family || 'ipv4') === 'ipv6') {
					v4ToV6[name] = c6;
					v6ToV4[c6] = name;
				}
			}
		});
		return { v4ToV6: v4ToV6, v6ToV4: v6ToV4 };
	},

	/* Given a member section name on a v4 interface, find its paired v6 member (if any). */
	getUciMemberPairs: function() {
		var ifacePairs = this.getUciPairs();
		var members = uci.sections('mwan3', 'member');
		var byKey = {};
		members.forEach(function(m) {
			var k = (m.interface || '') + '|' + (m.metric || '1') + '|' + (m.weight || '1');
			byKey[k] = m['.name'];
		});

		var v4ToV6 = {};
		var v6ToV4 = {};
		members.forEach(function(m) {
			var iface = m.interface || '';
			var v6iface = ifacePairs.v4ToV6[iface];
			if (!v6iface) return;
			var k6 = v6iface + '|' + (m.metric || '1') + '|' + (m.weight || '1');
			var m6 = byKey[k6];
			if (m6 && m6 !== m['.name']) {
				v4ToV6[m['.name']] = m6;
				v6ToV4[m6] = m['.name'];
			}
		});
		return { v4ToV6: v4ToV6, v6ToV4: v6ToV4 };
	},

	/* Combine two status severities (success / warning / danger / muted) into a card severity. */
	combineSeverity: function(s4, s6) {
		if (s4 === 'success' && s6 === 'success') return 'success';
		if (s4 === 'success' || s6 === 'success') return 'warning';
		if (s4 === 'warning' || s6 === 'warning') return 'warning';
		if (s4 === 'danger' || s6 === 'danger') return 'danger';
		return 'muted';
	}
});
