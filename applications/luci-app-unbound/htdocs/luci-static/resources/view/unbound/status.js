'use strict';
'require fs';
'require poll';
'require uci';
'require view';

const LOGREAD = '/sbin/logread';
const UC = '/usr/sbin/unbound-control';
const UC_CONF = '/var/lib/unbound/unbound.conf';
const MAX_SIZE = 262144;

/*
 * Cut text to MAX_SIZE at the last line break, used in the progress
 * handler and on success, as the response may complete before a
 * progress event above MAX_SIZE is handled.
 */
function capText(text) {
	if (text == null || text.length <= MAX_SIZE)
		return [text, false];

	text = text.substring(0, MAX_SIZE);

	return [text.substring(0, text.lastIndexOf('\n') + 1), true];
}

/*
 * Run unbound-control and stop reading after MAX_SIZE bytes.
 * Aborting the request closes the cgi-exec pipe, so unbound-control
 * terminates early instead of streaming huge local-zone or cache dumps.
 */
function ucExec(cmd) {
	let partial = null;

	return fs.exec_direct(UC, ['-c', UC_CONF, cmd], 'text', false, false, (ev) => {
		const xhr = ev.target;

		if (partial === null && ev.loaded > MAX_SIZE) {
			partial = capText(xhr.responseText)[0];
			xhr.abort();
		}
	}).then((res) => capText(res), (err) => {
		if (partial === null)
			throw err;

		return [partial, true];
	});
}

function setOutput(node, result, empty, scroll = true) {
	const [res, truncated] = result || [];

	if (!node)
		return;

	if (!res || !res.trim())
		node.value = empty;
	else if (truncated)
		node.value = res.trim() + '\n\n' + _('Output truncated after %d KiB.').format(MAX_SIZE / 1024);
	else
		node.value = res.trim();

	if (scroll)
		node.scrollTop = node.scrollHeight;
}

function textarea(id, rows, placeholder) {
	return E('textarea', {
		'id': id,
		'style': 'width: 100% !important; padding: 5px; font-family: monospace',
		'readonly': 'readonly',
		'wrap': 'off',
		'rows': rows,
		'placeholder': placeholder
	});
}

function pollUc(id, cmd, empty, scroll) {
	poll.add(() => {
		return L.resolveDefault(ucExec(cmd), null).then((res) => {
			setOutput(document.getElementById(id), res, empty, scroll);
		});
	});
}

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

		if (logread) {
			poll.add(() => {
				return L.resolveDefault(fs.exec_direct(LOGREAD, ['-e', 'unbound:']), null).then((res) => {
					setOutput(document.getElementById('logfile'), [res, false], _('No related logs yet!'));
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
