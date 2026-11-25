'use strict';
'require dom';
'require fs';
'require poll';
'require uci';
'require view';

const FILENAME = '/usr/sbin/unbound-control';

function parsePortForwards(srvText, extText) {
	const zoneToPort = { '.': '6053' };
	for (const text of [srvText || '', extText || '']) {
		for (const rawLine of text.split('\n')) {
			const line = rawLine.trim();
			if (!line || line.startsWith('#'))
				continue;
			const m = line.match(/^port-forward:\s*(\d+)\s+"?([^"\s]+)"?/);
			if (m) {
				let z = m[2];
				if (!z.endsWith('.'))
					z += '.';
				zoneToPort[z] = m[1];
			}
		}
	}
	return zoneToPort;
}

function parseForwardsOutput(fwdText, zoneToPort, mwanIfaces) {
	const zoneLabel = (zone) => {
		if (zone === '.') return _('Default / Active Primary ISP');
		if (zone === 'gfw.') return _('GFW / PT');
		if (zone === 'cu.') return _('China Unicom (chinaunicom)');
		if (zone === 'cm.') return _('China Mobile (chinamobile)');
		if (zone === 'ct.') return _('China Telecom (chinatelecom)');
		if (zone === 'cbn.') return _('China Broadnet (chinabroadnet)');
		if (zone === 'lte.') return _('4G/LTE (lte)');
		return zone;
	};

	const rows = [];
	const seen = new Set();
	for (const rawLine of (fwdText || '').split('\n')) {
		const line = rawLine.trim();
		if (!line)
			continue;
		const m = line.match(/^(\S+)\s+IN\s+forward(?:\s+\+[it]+)?\s+(.+)$/);
		if (m) {
			const zone = m[1];
			const port = zoneToPort[zone] || '-';
			const servers = m[2].trim();
			seen.add(zone);
			rows.push({ port, zone, label: zoneLabel(zone), servers });
		}
	}

	for (const [zone, port] of Object.entries(zoneToPort)) {
		if (!seen.has(zone)) {
			rows.push({ port, zone, label: zoneLabel(zone), servers: _('(none / root recursion)') });
		}
	}

	rows.sort((a, b) => {
		const pa = Number(a.port) || 99999;
		const pb = Number(b.port) || 99999;
		return pa - pb;
	});
	return rows;
}

function renderFwdTable(rows) {
	return [
		E('tr', { class: 'tr table-titles' }, [
			E('th', { class: 'th' }, _('Listening Port')),
			E('th', { class: 'th' }, _('Forward Zone')),
			E('th', { class: 'th' }, _('ISP DNS Group')),
			E('th', { class: 'th' }, _('Upstream DNS Servers')),
		]),
		...rows.map(r => E('tr', { class: 'tr' }, [
			E('td', { class: 'td' }, r.port),
			E('td', { class: 'td' }, r.zone),
			E('td', { class: 'td' }, r.label),
			E('td', { class: 'td', style: 'font-family: monospace' }, r.servers),
		]))
	];
}

return view.extend({
	load() {
		return L.resolveDefault(fs.stat(FILENAME), "")
			.then(stat => {
			if (!stat) {
				return Promise.all([
					L.resolveDefault(fs.stat('/sbin/logread'), {path: ''}),
					Promise.resolve({ path: '' }),
					Promise.resolve(null),
					Promise.resolve(null),
					Promise.resolve(null),
					Promise.resolve(null),
					Promise.resolve(null),
					Promise.resolve(''),
					Promise.resolve(''),
				]);
			} else {
				return Promise.all([
					L.resolveDefault(fs.stat('/sbin/logread'), {path: ''}),
					L.resolveDefault(fs.stat(FILENAME), {path: false}),
					L.resolveDefault(fs.exec_direct(FILENAME, ['-c', '/var/lib/unbound/unbound.conf', 'stats_noreset']).then(data => {return data}), {}),
					L.resolveDefault(fs.exec_direct(FILENAME, ['-c', '/var/lib/unbound/unbound.conf', 'list_local_data']).then(data => {return data}), {}),
					L.resolveDefault(fs.exec_direct(FILENAME, ['-c', '/var/lib/unbound/unbound.conf', 'list_local_zones']).then(data => {return data}), {}),
					L.resolveDefault(fs.exec_direct(FILENAME, ['-c', '/var/lib/unbound/unbound.conf', 'dump_cache']).then(data => {return data}), {}),
					L.resolveDefault(fs.exec_direct(FILENAME, ['-c', '/var/lib/unbound/unbound.conf', 'list_forwards']).then(data => {return data}), ''),
					fs.read('/etc/unbound/unbound_srv.conf').catch(() => ''),
					fs.read('/etc/unbound/unbound_ext.conf').catch(() => ''),
				]);
			}
		});
	},

	render([logread, uc, stats, data, zones, cache, forwards, srvText, extText]) {
		const zoneToPort = parsePortForwards(srvText, extText);

		L.Poll.add(() => {
			return L.resolveDefault(fs.exec_direct(logread.path, ['-e', 'unbound:'])).then(function(res) {
				const log = document.getElementById("logfile");
				log.value = res ? res.trim() : _('No related logs yet!');
				log.scrollTop = log.scrollHeight;
			});
		});

		if (uc.path) {
			// Stats
			L.Poll.add(() => {
				return L.resolveDefault(fs.exec_direct('/usr/sbin/unbound-control', ['-c', '/var/lib/unbound/unbound.conf', 'stats_noreset'])).then(function(res) {
					const stats = document.getElementById("stats");
					stats.value = res ? res.trim() : _('No stats yet!');
				});
			});
			// Local Data
			L.Poll.add(() => {
				return L.resolveDefault(fs.exec_direct('/usr/sbin/unbound-control', ['-c', '/var/lib/unbound/unbound.conf', 'list_local_data'])).then(function(res) {
					const ld = document.getElementById("local_data");
					ld.value = res ? res.trim() : _('No local data yet!');
					ld.scrollTop = ld.scrollHeight;
				});
			});
			// Zones Data
			L.Poll.add(() => {
				return L.resolveDefault(fs.exec_direct('/usr/sbin/unbound-control', ['-c', '/var/lib/unbound/unbound.conf', 'list_local_zones'])).then(function(res) {
					const zd = document.getElementById("zones_data");
					zd.value = res ? res.trim() :_('No zones data yet!');
					zd.scrollTop = zd.scrollHeight;
				});
			});
			// Cache Dump
			L.Poll.add(() => {
				return L.resolveDefault(fs.exec_direct('/usr/sbin/unbound-control', ['-c', '/var/lib/unbound/unbound.conf', 'dump_cache'])).then(function(res) {
					const dc = document.getElementById("cache_dump");
					dc.value = res ? (res.length > 262144 ? _('Unbound cache is too large to display in LuCI.') : res.trim()) : _('No cache dump yet!');
					dc.scrollTop = dc.scrollHeight;
				});
			});
			// ISP DNS Groups (list_forwards)
			L.Poll.add(() => {
				return L.resolveDefault(fs.exec_direct('/usr/sbin/unbound-control', ['-c', '/var/lib/unbound/unbound.conf', 'list_forwards'])).then(function(res) {
					const tbl = document.getElementById("isp_forwards_table");
					if (tbl) {
						dom.content(tbl, renderFwdTable(parseForwardsOutput(res, zoneToPort)));
					}
				});
			});
		}

		return E('div', [
				(!uc.path) ?
				E('div', { class: 'cbi-section' }, [
					E('div', { class: 'cbi-section-descr' }, _('This could display more statistics with the unbound-control package.')),
				]) : '',
				(uc.path) ?
				E('div', { class: 'cbi-section' }, [
					E('h3', _('ISP DNS Groups')),
					E('div', { class: 'cbi-section-descr' }, _('Active multi-ISP categorized forwarding groups and upstream DNS servers managed by mwan3 / unbound-control.')),
					E('table', { 'class': 'table', 'id': 'isp_forwards_table' }, renderFwdTable(parseForwardsOutput(forwards, zoneToPort))),
				]) : '',
				(uc.path) ?
				E('div', { class: 'cbi-section' }, [
					E('div', { class: 'cbi-section-descr' }, _('This shows Unbound self reported performance statistics.')),
					E('textarea', {
						'id': 'stats',
						'style': 'width: 100% !important; padding: 5px; font-family: monospace',
						'readonly': 'readonly',
						'wrap': 'off',
						'rows': 10,
						'value': stats,
						'placeholder': _('Statistics'),
				})]) : '',
				(uc.path) ?
				E('div', { class: 'cbi-section' }, [
					E('div', { class: 'cbi-section-descr' }, _("This shows Unbound 'local-data:' entries from default, .conf, or control.")),
					E('textarea', {
						'id': 'local_data',
						'style': 'width: 100% !important; padding: 5px; font-family: monospace',
						'readonly': 'readonly',
						'wrap': 'off',
						'rows': 10,
						'value': data,
						'placeholder': _('Local Data'),
				})]) : '',
				(uc.path) ?
				E('div', { class: 'cbi-section' }, [
					E('div', { class: 'cbi-section-descr' }, _("This shows Unbound 'local-zone:' entries from default, .conf, or control.")),
					E('textarea', {
						'id': 'zones_data',
						'style': 'width: 100% !important; padding: 5px; font-family: monospace',
						'readonly': 'readonly',
						'wrap': 'off',
						'rows': 10,
						'value': zones,
						'placeholder': _('Local Zones'),
				})]) : '',
				(uc.path) ?
				E('div', { class: 'cbi-section' }, [
					E('div', { class: 'cbi-section-descr' }, _("This shows 'ubound-control dump_cache' for auditing records including DNSSEC.")),
					E('textarea', {
						'id': 'cache_dump',
						'style': 'width: 100% !important; padding: 5px; font-family: monospace',
						'readonly': 'readonly',
						'wrap': 'off',
						'rows': 10,
						'value': cache,
						'placeholder': _('DNS Cache'),
				})]) : '',
				E('div', { class: 'cbi-map' },
					E('div', { class: 'cbi-section' }, [
					E('div', { class: 'cbi-section-descr' }, _('This shows syslog filtered for events involving Unbound.')),
					E('textarea', {
						'id': 'logfile',
						'style': 'width: 100% !important; padding: 5px; font-family: monospace',
						'readonly': 'readonly',
						'wrap': 'off',
						'rows': 25,
						'placeholder': _('Log'),
					}),
				])),
			]);
	},

	handleSaveApply: null,
	handleSave: null,
	handleReset: null
});
