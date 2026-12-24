'use strict';
'require form';
'require fs';
'require rpc';
'require uci';
'require ui';
'require view';

const RESOLV_FILE = '/tmp/resolv.conf.d/resolv.conf.auto';
const HELP_URL = 'https://github.com/openwrt/packages/blob/master/net/unbound/files/README.md';

const esc = (v) => '%h'.format(v);

let section_enabled = false;
let daemon_enabled = false;

const callRcInit = rpc.declare({
	object: 'rc',
	method: 'init',
	params: [ 'name', 'action' ],
	expect: { result: false }
});

const ISP_DEFAULTS = {
	chinatelecom: { prio: 1 },
	chinaunicom: { prio: 2, sec: 'cu', zone: 'cu.', port: '6055', servers: ['221.6.4.66', '58.240.57.33', '2408:8888::8', '2408:8000:aaaa::'] },
	chinamobile: { prio: 3, sec: 'cm', zone: 'cm.', port: '6056', servers: ['112.4.0.55', '221.131.143.69', '2409:8020:2000::8', '2409:8020:2000::88'] },
	chinabroadnet: { prio: 4, sec: 'cbn', zone: 'cbn.', port: '6057', servers: ['223.5.5.5', '119.29.29.29', '2400:3200::1', '240c::6666'] },
	lte: { prio: 5, sec: 'lte', zone: 'lte.', port: '6058', servers: ['218.4.4.4', '218.2.2.2', '240e:5a::6666', '240e:5b::6666'] },
};

return view.extend({
	load() {
		return Promise.all([
			fs.read(RESOLV_FILE).catch(() => ''),
			fs.exec('/sbin/logread', ['-e', 'unbound.*error.*ssl library']).catch(() => ''),
			fs.exec_direct('/usr/sbin/unbound-control', ['-c', '/var/lib/unbound/unbound.conf', 'list_forwards']).catch(() => ''),
			fs.read('/etc/unbound/unbound_srv.conf').catch(() => ''),
			uci.load('unbound'),
			uci.load('mwan3').catch(() => null),
		]).then(([resolv, logerr, forwards, srvText]) => {
			const liveForwards = {};
			for (const raw of (forwards || '').split('\n')) {
				const m = raw.trim().match(/^(\S+)\s+IN\s+forward(?:\s+\+[it]+)?\s+(.+)$/);
				if (m)
					liveForwards[m[1]] = m[2].trim();
			}
			const srvPorts = {};
			for (const raw of (srvText || '').split('\n')) {
				const m = raw.trim().match(/^port-forward:\s*(\d+)\s+"?([^"\s]+)"?/);
				if (m) {
					const z = m[2].endsWith('.') ? m[2] : (m[2] + '.');
					srvPorts[z] = m[1];
				}
			}

			const configuredIsps = new Set();
			const ispPrio = {};
			for (const sec of uci.sections('mwan3', 'interface')) {
				if (sec.enabled === '0' || !sec.isp)
					continue;
				configuredIsps.add(sec.isp);
				const defPrio = (ISP_DEFAULTS[sec.isp] && ISP_DEFAULTS[sec.isp].prio) || 100;
				const p = sec.isp_priority ? Number(sec.isp_priority) : defPrio;
				if (ispPrio[sec.isp] === undefined || p < ispPrio[sec.isp])
					ispPrio[sec.isp] = p;
			}

			let primaryIsp = null;
			let bestPrio = 9999;
			for (const [ispName, p] of Object.entries(ispPrio)) {
				if (p < bestPrio) {
					bestPrio = p;
					primaryIsp = ispName;
				}
			}

			/* Auto-add missing secondary ISP zones configured in mwan3 interfaces */
			const existingIsps = new Set();
			for (const z of uci.sections('unbound', 'zone')) {
				if (z.isp)
					existingIsps.add(z.isp);
			}
			for (const ispName of configuredIsps) {
				if (ispName === primaryIsp || existingIsps.has(ispName))
					continue;
				const def = ISP_DEFAULTS[ispName];
				if (def && def.sec && !uci.get('unbound', def.sec)) {
					uci.add('unbound', 'zone', def.sec);
					uci.set('unbound', def.sec, 'enabled', '1');
					uci.set('unbound', def.sec, 'fallback', '0');
					uci.set('unbound', def.sec, 'zone_type', 'forward_zone');
					uci.set('unbound', def.sec, 'zone_name', [def.zone]);
					uci.set('unbound', def.sec, 'fwd_port', def.port);
					uci.set('unbound', def.sec, 'isp', ispName);
					uci.set('unbound', def.sec, 'server', def.servers);
					uci.set('unbound', def.sec, 'dns_assist', 'none');
				}
			}

			return {
				resolvContent: resolv || '',
				logerr: (logerr && logerr.stdout) ? logerr.stdout.trim().slice(-250) : null,
				liveForwards,
				srvPorts,
				configuredIsps,
				primaryIsp,
			};
		});
	},

	render({resolvContent, logerr, liveForwards, srvPorts, configuredIsps, primaryIsp}) {
		const m = new form.Map('unbound');

		daemon_enabled = uci.get('unbound', 'ub_main', 'enabled');

		if (logerr) {
			ui.addTimeLimitedNotification(null, E('p', [ _('Note: SSL/TLS library is missing an API. Please review syslog. >> logread ... '), logerr ]), 7000, 'warning');
		}

		const s = m.section(form.TableSection, 'zone', _('Zones'),
			_('Organize directed forward, stub, and authoritative zones' +
			' <a href="%s" target="_blank">(help)</a>.'.format(HELP_URL)));
		s.anonymous = false;
		s.addremove = true;
		s.sortable = true;
		s.filter = function(section_id) {
			const zIsp = uci.get('unbound', section_id, 'isp');
			if (zIsp && configuredIsps.size > 0 && !configuredIsps.has(zIsp))
				return false;
			return true;
		};

		s.extedit = L.url(`admin/services/unbound/zone-details/%s`);
		s.handleAdd = function(ev, name) {
			const sid = name ? name.trim() : '';
			if (!sid)
				return;
			uci.add('unbound', 'zone', sid);
			uci.set('unbound', sid, 'enabled', '1');
			uci.set('unbound', sid, 'fallback', '0');
			uci.set('unbound', sid, 'zone_type', 'forward_zone');
			uci.set('unbound', sid, 'dns_assist', 'none');
			return m.save().then(() => {
				window.location.assign(L.url(`admin/services/unbound/zone-details/${sid}`));
			});
		};

		const ztype = s.option(form.DummyValue, 'zone_type', _('Type'));
		ztype.rawhtml = true;
		ztype.cfgvalue = function(section_id) {
			const type = uci.get('unbound', section_id, 'zone_type');
			const tls = uci.get('unbound', section_id, 'tls_upstream');
			if (type?.includes('forward')) return tls === '1' ? _('Forward TLS') : _('Forward');
			if (type?.includes('stub')) return _('Recurse');
			if (type?.includes('auth')) return _('AXFR');
			return _('Undefined');
		};

		const zones = s.option(form.DummyValue, 'zone_name', _('Zones'));
		zones.rawhtml = true;
		zones.cfgvalue = function(section_id) {
			const type = uci.get('unbound', section_id, 'zone_type');
			const raw = uci.get('unbound', section_id, 'zone_name');
			const list = Array.isArray(raw) ? raw : raw?.split(/\s+/) || [];
			if (list.length === 0) return '(empty)';

			const html = list.map(name =>
				`<var>${name === '.' ? _('(root)') : esc(name)}</var>`
			).join(', ');

			if (type?.includes('forward')) return _('accept upstream results for') + ' ' + html;
			if (type?.includes('stub')) return _('select recursion for') + ' ' + html;
			if (type?.includes('auth')) return _('prefetch zone files for') + ' ' + html;

			return _('unknown action for') + ' ' + html;
		};

		const fp = s.option(form.DummyValue, 'fwd_port', _('Port / ISP'));
		fp.rawhtml = true;
		fp.cfgvalue = function(section_id) {
			const p = uci.get('unbound', section_id, 'fwd_port');
			const isp = uci.get('unbound', section_id, 'isp');
			const raw = uci.get('unbound', section_id, 'zone_name');
			const list = Array.isArray(raw) ? raw : raw?.split(/\s+/) || [];
			const firstZ = list[0] ? (list[0].endsWith('.') ? list[0] : (list[0] + '.')) : '';
			const portVal = p || srvPorts[firstZ] || (firstZ === '.' ? '6053' : '-');
			const ispVal = isp || (firstZ === '.' ? primaryIsp : null);
			return ispVal ? `<var>${portVal}</var> (${ispVal})` : `<var>${portVal}</var>`;
		};

		const servers = s.option(form.DummyValue, 'server', _('Servers'));
		servers.rawhtml = true;
		servers.cfgvalue = function(section_id) {
			const servers = uci.get('unbound', section_id, 'server');
			const url = uci.get('unbound', section_id, 'url_dir');
			const type = uci.get('unbound', section_id, 'zone_type');
			const tls = uci.get('unbound', section_id, 'tls_upstream');
			const tlsName = uci.get('unbound', section_id, 'tls_index');
			const useResolv = uci.get('unbound', section_id, 'resolv_conf');

			const list = Array.isArray(servers) ? servers : servers?.split(/\s+/) || [];
			let out = list.map(s => `<var>${esc(s)}</var>`).join(', ');

			if (out) out = _('use nameservers') + ' ' + out;

			if (tls === '1' && tlsName)
				out += ' ' + _('with default certificate for <var>%s</var>').format(esc(tlsName));

			if (type?.includes('auth') && url)
				out += _(', and try <var>%s</var>').format(esc(url));
			else if (!type?.includes('auth') && url)
				out += (out ? ' ' : '') + _('download from <var>%s</var>').format(esc(url));

			if (type?.includes('forward') && useResolv === '1') {
				const lines = resolvContent.split('\n');
				const resolvNameservers = [];
				for (let i = 0; i < lines.length; i++) {
					if (lines[i].match(/^\s*nameserver\b/)) {
						resolvNameservers.push(`<var>${esc(lines[i].match(/^\s*nameserver\b(.*)$/)[1])}</var>`);
					}
				}
				if (!out && resolvNameservers.length > 0)
					out = _('use <var>%s</var> nameservers').format(RESOLV_FILE) + ' ' + resolvNameservers.join(', ');
				else if (resolvNameservers.length > 0)
					out += _(', and <var>%s</var> entries').format(RESOLV_FILE) + ' ' + resolvNameservers.join(', ');
			}

			const rawZ = uci.get('unbound', section_id, 'zone_name');
			const zList = Array.isArray(rawZ) ? rawZ : rawZ?.split(/\s+/) || [];
			const z0 = zList[0] ? (zList[0].endsWith('.') ? zList[0] : (zList[0] + '.')) : '';
			if (z0 && liveForwards[z0]) {
				if (!out)
					out = _('Live (mwan3): ') + `<var>${liveForwards[z0]}</var>`;
				else
					out += '<br/>' + _('Live: ') + `<var>${liveForwards[z0]}</var>`;
			}

			return out || '(empty)';
		};

		s.option(form.Flag, 'fallback', _('Fallback')).rmempty = false;
		const ena = s.option(form.Flag, 'enabled', _('Enable'))
		ena.rmempty = false;
		ena.load = (section_id) => { 
			let _temp = uci.get('unbound', section_id, 'enabled');
			if (_temp === '1') section_enabled = true;
			return _temp;
		}

		return m.render();
	},

	handleSaveApply(ev, mode) {
		const cmd = daemon_enabled ? 'reload' : 'stop';

		const Fn = L.bind(() => {
			if (section_enabled) callRcInit('unbound', cmd);
			document.removeEventListener('uci-applied', Fn);
		});
		document.addEventListener('uci-applied', Fn);
		this.super('handleSaveApply', [ev, mode]);
	}
});
