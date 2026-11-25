'use strict';
'require form';
'require fs';
'require rpc';
'require uci';
'require view';

const callRcInit = rpc.declare({
	object: 'rc',
	method: 'init',
	params: [ 'name', 'action' ],
	expect: { result: false }
});

function parseUnboundConfs(srvText, extText) {
	const ports = {};
	const srvFilterModes = {};
	const ensure = (p) => {
		if (!ports[p])
			ports[p] = { port: p, zone: null, nftsets: new Set() };
		return ports[p];
	};

	for (const text of [srvText || '', extText || '']) {
		for (const rawLine of text.split('\n')) {
			const line = rawLine.trim();
			if (!line || line.startsWith('#'))
				continue;

			let m = line.match(/^interface:\s*\S+@(\d+)/);
			if (m)
				ensure(m[1]);

			m = line.match(/^port-forward:\s*(\d+)\s+"?([^"\s]+)"?/);
			if (m) {
				const entry = ensure(m[1]);
				entry.zone = m[2];
			}

			m = line.match(/^port-filter-aaaa:\s*(\d+)\s+(\S+)/);
			if (m) {
				ensure(m[1]);
				srvFilterModes[m[1]] = m[2];
			}
		}
	}
	return { ports, srvFilterModes };
}

function parseDnsmasqConfs(confTexts, ports) {
	const domainPort = {};
	const domainSets = {};

	for (const text of confTexts) {
		if (!text)
			continue;
		for (const rawLine of text.split('\n')) {
			const line = rawLine.trim();
			if (!line || line.startsWith('#'))
				continue;

			if (line.startsWith('server=')) {
				const m = line.match(/^server=\/([^/]*)\/(?:127\.0\.0\.1|::1)#(\d+)/);
				if (m) {
					const dom = m[1] || '.';
					const port = m[2];
					domainPort[dom] = port;
					if (!ports[port])
						ports[port] = { port, zone: null, nftsets: new Set() };
				}
			} else if (line.startsWith('nftset=')) {
				const m = line.match(/^nftset=\/([^/]*)\/(.+)/);
				if (m) {
					const dom = m[1] || '.';
					const parts = m[2].split(',');
					if (!domainSets[dom])
						domainSets[dom] = new Set();
					for (const part of parts) {
						const segs = part.trim().split('#');
						if (segs.length >= 4)
							domainSets[dom].add(segs[segs.length - 1]);
					}
				}
			}
		}
	}

	for (const [dom, port] of Object.entries(domainPort)) {
		const sets = domainSets[dom];
		if (sets && ports[port]) {
			for (const s of sets)
				ports[port].nftsets.add(s);
		}
	}
}

return view.extend({
	load() {
		return Promise.all([
			fs.read('/etc/unbound/unbound_srv.conf').catch(() => ''),
			fs.read('/etc/unbound/unbound_ext.conf').catch(() => ''),
			fs.list('/etc/dnsmasq.d').catch(() => []),
			uci.load('unbound')
		]).then(([srvText, extText, dnsmasqEntries]) => {
			const { ports, srvFilterModes } = parseUnboundConfs(srvText, extText);
			const confFiles = (dnsmasqEntries || [])
				.filter(e => e.type === 'file' && e.name.endsWith('.conf'))
				.map(e => fs.read('/etc/dnsmasq.d/' + e.name).catch(() => ''));

			return Promise.all(confFiles).then(confTexts => {
				parseDnsmasqConfs(confTexts, ports);
				if (uci.sections('unbound', 'port_filter_aaaa').length === 0) {
					const sorted = Object.values(ports).sort((a, b) => Number(a.port) - Number(b.port));
					for (const info of sorted) {
						const sid = uci.add('unbound', 'port_filter_aaaa');
						uci.set('unbound', sid, 'port', info.port);
						uci.set('unbound', sid, 'mode', srvFilterModes[info.port] || 'off');
					}
				}
				return { ports };
			});
		});
	},

	render({ ports }) {
		const m = new form.Map('unbound', _('AAAA Filter'),
			_('Configure Unbound AAAA filtering by listening port or specific domain. Specific domain rules (longest suffix match) override port rules.'));

		const sortedPorts = Object.values(ports).sort((a, b) => Number(a.port) - Number(b.port));

		const ps = m.section(form.TableSection, 'port_filter_aaaa', _('Port AAAA Filter Rules'),
			_('Override or define AAAA filtering mode for Unbound listening ports (ports and associated dnsmasq nftsets are auto-detected).'));
		ps.anonymous = true;
		ps.addremove = true;

		const pOpt = ps.option(form.Value, 'port', _('Listening Port'));
		pOpt.datatype = 'port';
		pOpt.rmempty = false;
		for (const info of sortedPorts) {
			const details = [];
			if (info.zone)
				details.push(info.zone);
			else if (info.port === '6053' || info.port === '53')
				details.push('.');
			if (info.nftsets.size > 0)
				details.push('nftset: ' + Array.from(info.nftsets).slice(0, 4).join(', '));
			const label = details.length > 0
				? '%s (%s)'.format(info.port, details.join(' — '))
				: info.port;
			pOpt.value(info.port, label);
		}

		const pMode = ps.option(form.ListValue, 'mode', _('Filter Mode'));
		pMode.rmempty = false;
		pMode.default = 'has-a';
		pMode.value('has-a', _('Filter when A record exists (has-a)'));
		pMode.value('always', _('Always filter AAAA (always)'));
		pMode.value('off', _('Disabled (off)'));

		const ds = m.section(form.TableSection, 'domain_filter_aaaa', _('Domain AAAA Filter Rules'),
			_('Per-domain AAAA filtering rules (suffix-matched). Overrides port-level settings above.'));
		ds.anonymous = true;
		ds.addremove = true;

		const dOpt = ds.option(form.Value, 'domain', _('Domain'));
		dOpt.datatype = 'hostname';
		dOpt.rmempty = false;
		dOpt.placeholder = 'youtube.com';

		const dMode = ds.option(form.ListValue, 'mode', _('Filter Mode'));
		dMode.rmempty = false;
		dMode.default = 'has-a';
		dMode.value('has-a', _('Filter when A record exists (has-a)'));
		dMode.value('always', _('Always filter AAAA (always)'));
		dMode.value('off', _('Disabled (off)'));

		return m.render();
	},

	handleSaveApply(ev, mode) {
		const enabled = uci.get('unbound', 'ub_main', 'enabled');
		const cmd = enabled ? 'reload' : 'stop';

		const Fn = L.bind(() => {
			callRcInit('unbound', cmd);
			document.removeEventListener('uci-applied', Fn);
		});
		document.addEventListener('uci-applied', Fn);
		this.super('handleSaveApply', [ev, mode]);
	}
});
