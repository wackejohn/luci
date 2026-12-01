'use strict';
'require baseclass';
'require rpc';
'require mwan3.components as components';
'require mwan3.dualstack as dualstack';

const callMwan3Status = rpc.declare({
	object: 'mwan3',
	method: 'status',
	params: ['section'],
	expect: {  },
});

return baseclass.extend({
	title: _('MultiWAN Manager'),

	load: function() {
		return Promise.all([
			callMwan3Status("interfaces"),
		]);
	},

	render: function (result) {
		if (!result[0].interfaces)
			return null;

		components.loadStyle();

		var container = E('div', { 'class': 'mwan3-flexwrap' });

		dualstack.groupRuntimeInterfaces(result[0].interfaces).forEach(function(entry) {
			if (entry.dual) {
				var si4 = components.statusInfo(entry.v4);
				var si6 = components.statusInfo(entry.v6);
				var sev = dualstack.combineSeverity(si4.severity, si6.severity);

				var l4 = [ E('strong', {}, 'IPv4:\u00a0'), components.statusText(si4.label, si4.severity) ];
				if (si4.duration != null) l4.push('\u00a0(%t)'.format(si4.duration));

				var l6 = [ E('strong', {}, 'IPv6:\u00a0'), components.statusText(si6.label, si6.severity) ];
				if (si6.duration != null) l6.push('\u00a0(%t)'.format(si6.duration));

				container.appendChild(components.card(sev, [
					E('div', {}, [ E('strong', {}, _('Interface') + ':\u00a0'), entry.name ]),
					E('div', {}, l4),
					E('div', {}, l6),
				], 'mwan3-card--sm mwan3-card--grow'));
				return;
			}

			var d = entry.data;
			var si = components.statusInfo(d);
			var children = [
				E('div', {}, [ E('strong', {}, _('Interface') + ':\u00a0'), entry.name ]),
				E('div', {}, [ E('strong', {}, _('Status') + ':\u00a0'), components.statusText(si.label, si.severity) ]),
			];
			if (si.duration != null)
				children.push(E('div', {}, [ E('strong', {}, si.durationLabel + ':\u00a0'), '%t'.format(si.duration) ]));

			container.appendChild(components.card(si.severity, children, 'mwan3-card--sm mwan3-card--grow'));
		});

		return container;
	}
});
