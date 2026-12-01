'use strict';
'require form';
'require view';
'require uci';
'require ui';
'require mwan3.components as components';
'require mwan3.dualstack as dualstack';
'require mwan3.validators as validators';

return view.extend({
	load: function() {
		return Promise.all([
			uci.load('mwan3')
		]);
	},

	render: function () {
		components.loadStyle();

		let m, s, o;
		var showSplit = localStorage.getItem('mwan3.splitIpv6Members') === '1';

		m = new form.Map('mwan3', _('MultiWAN Manager - Members'),
			_('Members are profiles attaching a metric and weight to an MWAN interface.') + '<br />' +
			_('Names may contain characters A-Z, a-z, 0-9, _ and no spaces.') + '<br />' +
			_('Members may not share the same name as configured interfaces, policies or rules.'));

		s = m.section(form.GridSection, 'member');
		s.addremove = true;
		s.anonymous = false;
		s.nodescriptions = true;

		s.cfgsections = function() {
			var all = form.GridSection.prototype.cfgsections.apply(this, arguments);
			if (showSplit) return all;
			var pairs = dualstack.getUciMemberPairs();
			return all.filter(function(name) { return !pairs.v6ToV4[name]; });
		};

		var origRemove = s.handleRemove;
		s.handleRemove = function(section_id, ev) {
			if (!showSplit) {
				var pairs = dualstack.getUciMemberPairs();
				var m6 = pairs.v4ToV6[section_id];
				if (m6) uci.remove('mwan3', m6);
			}
			return origRemove.apply(this, arguments);
		};

		/* This name length error check can likely be removed when mwan3 migrates to nftables */
		s.renderSectionAdd = function(extra_class) {
			var el = form.GridSection.prototype.renderSectionAdd.apply(this, arguments),
				nameEl = el.querySelector('.cbi-section-create-name');
			ui.addValidator(nameEl, 'uciname', true, function(v) {
				if (validators.sectionNameInUse(v))
					return _('Members may not share the same name as configured interfaces, policies or rules.');
				if (v.length > 15) return _('Name length shall not exceed 15 characters');
				return true;
			}, 'blur', 'keyup');
			el.appendChild(E('div', { 'class': 'mwan3-banner' },
				_('The Policy tab creates and manages members automatically. Only edit this section if you need custom metric or weight values.')));
			return el;
		};

		o = s.option(form.ListValue, 'interface', _('Interface'));
		var options = uci.sections('mwan3', 'interface')
		for (var i = 0; i < options.length; i++) {
			var value = options[i]['.name'];
			o.value(value);
		}

		o = s.option(form.DummyValue, '_stack', _('Stack'));
		o.modalonly = false;
		o.textvalue = function(section_id) {
			var iface = uci.get('mwan3', section_id, 'interface') || '';
			var fam = uci.get('mwan3', iface, 'family') || 'ipv4';
			if (fam === 'both')
				return 'IPv4 + IPv6';
			if (!showSplit) {
				var pairs = dualstack.getUciMemberPairs();
				if (pairs.v4ToV6[section_id])
					return 'IPv4 + IPv6';
			}
			return fam === 'ipv6' ? 'IPv6' : 'IPv4';
		};

		o = s.option(form.Value, 'metric', _('Metric'),
			_('Acceptable values: 1-256. Defaults to 1 if not set'));
		o.datatype = 'range(1, 256)';
		o.write = function(section_id, val) {
			uci.set('mwan3', section_id, 'metric', val);
			if (!showSplit) {
				var pairs = dualstack.getUciMemberPairs();
				var m6 = pairs.v4ToV6[section_id];
				if (m6) uci.set('mwan3', m6, 'metric', val);
			}
		};

		o = s.option(form.Value, 'weight', _('Weight'),
			_('Acceptable values: 1-1000. Defaults to 1 if not set'));
		o.datatype = 'range(1, 1000)';
		o.write = function(section_id, val) {
			uci.set('mwan3', section_id, 'weight', val);
			if (!showSplit) {
				var pairs = dualstack.getUciMemberPairs();
				var m6 = pairs.v4ToV6[section_id];
				if (m6) uci.set('mwan3', m6, 'weight', val);
			}
		};

		return m.render().then(function(node) {
			var cb = E('input', {
				'type': 'checkbox',
				'id': 'pref_split_ipv6_members',
				'change': function() {
					localStorage.setItem('mwan3.splitIpv6Members', this.checked ? '1' : '0');
					window.location.reload();
				}
			});
			cb.checked = showSplit;

			var toolbar = E('div', { 'class': 'mwan3-pb-toolbar', 'style': 'margin-bottom:8px;' }, [
				E('label', { 'for': 'pref_split_ipv6_members', 'class': 'mwan3-pb-pref', 'style': 'display:inline-flex;align-items:center;gap:6px;cursor:pointer;' },
					[ cb, _('Show separate IPv6 (_6) members') ])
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
