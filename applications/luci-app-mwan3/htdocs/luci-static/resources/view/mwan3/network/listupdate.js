'use strict';
'require form';
'require fs';
'require poll';
'require uci';
'require ui';
'require view';

const LOG_FILE = '/var/log/mwan3-list-update.log';
const UPDATE_SCRIPT = '/lib/mwan3/mwan3-list-update.uc';

return view.extend({
	load() {
		return Promise.all([
			uci.load('mwan3'),
			fs.read(LOG_FILE).catch(() => '')
		]);
	},

	render([, logText]) {
		if (!uci.get('mwan3', 'list_update')) {
			uci.add('mwan3', 'list_update', 'list_update');
		}

		const m = new form.Map('mwan3', _('MultiWAN Manager - List Update'),
			_('Automatically update ISP IP lists (nftsets), Telegram CIDRs, and GFWList dnsmasq rules (preserving custom.conf) with persistent update logging.'));

		const s = m.section(form.NamedSection, 'list_update', 'list_update', _('Auto-Update Settings'));
		s.anonymous = false;
		s.addremove = false;

		let o;

		o = s.option(form.Flag, 'enabled', _('Enable Scheduled Update'),
			_('Enable periodic background updates via cron'));
		o.default = '0';
		o.rmempty = false;

		o = s.option(form.Value, 'cron', _('Cron Schedule'),
			_('Standard 5-field cron expression (default: daily at 04:30)'));
		o.default = '30 4 * * *';
		o.placeholder = '30 4 * * *';
		o.depends('enabled', '1');

		o = s.option(form.Flag, 'update_isp', _('Update ISP nftsets'),
			_('Update China Telecom/Unicom/Mobile/China/CERNET/Tietong IP lists and Telegram CIDRs'));
		o.default = '1';
		o.rmempty = false;

		o = s.option(form.Flag, 'update_gfwlist', _('Update GFWList'),
			_('Fetch GFWList and regenerate /etc/dnsmasq.d/gfwlist.conf without conflicting with custom.conf'));
		o.default = '1';
		o.rmempty = false;

		o = s.option(form.Value, 'gfw_port', _('GFWList DNS Port'),
			_('Unbound listening port for GFWList queries'));
		o.datatype = 'port';
		o.default = '6054';
		o.placeholder = '6054';
		o.depends('update_gfwlist', '1');

		o = s.option(form.Value, 'gfw_nftset_v4', _('GFWList IPv4 nftset'));
		o.default = 'gfwlist';
		o.placeholder = 'gfwlist';
		o.depends('update_gfwlist', '1');

		o = s.option(form.Value, 'gfw_nftset_v6', _('GFWList IPv6 nftset'));
		o.default = 'gfwlist6';
		o.placeholder = 'gfwlist6';
		o.depends('update_gfwlist', '1');

		o = s.option(form.Value, 'isp_url_base', _('ISP IP List Base URL'));
		o.placeholder = 'https://china-operator-ip.yfgao.com';
		o.value('https://china-operator-ip.yfgao.com', 'https://china-operator-ip.yfgao.com (EdgeOne CN)');
		o.value('https://gaoyifan.github.io/china-operator-ip', 'https://gaoyifan.github.io/china-operator-ip (GitHub Pages)');
		o.rmempty = true;
		o.depends('update_isp', '1');

		o = s.option(form.Value, 'telegram_url', _('Telegram CIDR URL'));
		o.placeholder = 'https://core.telegram.org/resources/cidr.txt';
		o.rmempty = true;
		o.depends('update_isp', '1');

		o = s.option(form.Value, 'gfwlist_url', _('GFWList URL'));
		o.placeholder = 'https://raw.githubusercontent.com/gfwlist/gfwlist/master/gfwlist.txt';
		o.rmempty = true;
		o.depends('update_gfwlist', '1');

		o = s.option(form.DynamicList, 'extra_domain', _('Extra GFWList Domains'),
			_('Additional domains to include in gfwlist.conf'));
		o.placeholder = 'example.com';
		o.depends('update_gfwlist', '1');

		o = s.option(form.DynamicList, 'exclude_domain', _('Excluded GFWList Domains'),
			_('Domains to exclude from gfwlist.conf (custom.conf domains are excluded automatically)'));
		o.placeholder = 'example.cn';
		o.depends('update_gfwlist', '1');

		const runUpdate = (mode, btn) => {
			btn.disabled = true;
			ui.addTimeLimitedNotification(null, E('p', _('Started list update task (%s)... Check log below.').format(mode)), 5000, 'info');
			fs.exec(UPDATE_SCRIPT, [mode]).then(res => {
				btn.disabled = false;
				if (res.code !== 0) {
					ui.addTimeLimitedNotification(null, E('p', _('Update task exited with code %d').format(res.code)), 6000, 'warning');
				}
				return fs.read(LOG_FILE).catch(() => '');
			}).then(txt => {
				const el = document.getElementById('mwan3_list_update_log');
				if (el) {
					el.value = txt ? txt.trim() : _('No update logs yet.');
					el.scrollTop = el.scrollHeight;
				}
			}).catch(err => {
				btn.disabled = false;
				ui.addTimeLimitedNotification(null, E('p', _('Failed to run update: %s').format(err.message)), 6000, 'error');
			});
		};

		poll.add(() => {
			return fs.read(LOG_FILE).catch(() => '').then(txt => {
				const el = document.getElementById('mwan3_list_update_log');
				if (el) {
					const val = txt ? txt.trim() : _('No update logs yet.');
					if (el.value !== val) {
						el.value = val;
						el.scrollTop = el.scrollHeight;
					}
				}
			});
		}, 3);

		return m.render().then(formNode => {
			const btnAll = E('button', {
				'class': 'btn cbi-button cbi-button-action',
				'style': 'margin-right: 8px;',
				'click': ui.createHandlerFn(this, function(ev) { runUpdate('all', ev.currentTarget); })
			}, _('Update All Now'));

			const btnIsp = E('button', {
				'class': 'btn cbi-button cbi-button-apply',
				'style': 'margin-right: 8px;',
				'click': ui.createHandlerFn(this, function(ev) { runUpdate('nftset', ev.currentTarget); })
			}, _('Update ISP nftsets'));

			const btnGfw = E('button', {
				'class': 'btn cbi-button cbi-button-apply',
				'style': 'margin-right: 8px;',
				'click': ui.createHandlerFn(this, function(ev) { runUpdate('gfwlist', ev.currentTarget); })
			}, _('Update GFWList'));

			const btnClear = E('button', {
				'class': 'btn cbi-button cbi-button-reset',
				'click': ui.createHandlerFn(this, function() {
					return fs.write(LOG_FILE, '').then(() => {
						const el = document.getElementById('mwan3_list_update_log');
						if (el) el.value = _('No update logs yet.');
					});
				})
			}, _('Clear Log'));

			const logSection = E('div', { 'class': 'cbi-section' }, [
				E('h3', _('Manual Update & Log')),
				E('div', { 'class': 'cbi-section-descr', 'style': 'margin-bottom: 10px;' }, [
					btnAll, btnIsp, btnGfw, btnClear
				]),
				E('textarea', {
					'id': 'mwan3_list_update_log',
					'style': 'width: 100%; font-family: monospace; padding: 6px;',
					'readonly': 'readonly',
					'wrap': 'off',
					'rows': 16
				}, logText ? logText.trim() : _('No update logs yet.'))
			]);

			formNode.appendChild(logSection);
			return formNode;
		});
	},

	handleSaveApply(ev, mode) {
		const Fn = L.bind(() => {
			fs.exec(UPDATE_SCRIPT, ['sync_cron']).catch(() => {});
			document.removeEventListener('uci-applied', Fn);
		});
		document.addEventListener('uci-applied', Fn);
		return this.super('handleSaveApply', [ev, mode]);
	}
});
