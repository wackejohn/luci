'use strict';
'require baseclass';
'require rpc';

var callPduStatus = rpc.declare({
	object: 'open_pdu',
	method: 'status'
});

function fmt(val, dec) {
	return (typeof val === 'number') ? val.toFixed(dec) : '-';
}

return baseclass.extend({
	title: _('Smart PDU'),

	load: function() {
		return callPduStatus().catch(function() { return null; });
	},

	render: function(data) {
		var s = (data && data.summary) ? data.summary : null;
		var targetUrl = L.url('admin', 'pdu', 'overview');

		var bar = E('div', {
			'style': 'display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;padding:10px 4px;'
		});

		if (s) {
			var info = E('div', { 'style': 'display:flex;flex-wrap:wrap;gap:18px;align-items:baseline;' }, [
				E('span', {}, [ E('small', { 'style': 'opacity:0.7;' }, _('Total Power') + ': '), E('strong', { 'style': 'font-size:18px;color:#16a34a;' }, fmt(s.total_power, 1) + ' W') ]),
				E('span', {}, [ E('small', { 'style': 'opacity:0.7;' }, _('Voltage') + ': '), E('strong', {}, fmt(s.voltage, 1) + ' V') ]),
				E('span', {}, [ E('small', { 'style': 'opacity:0.7;' }, _('Total Current') + ': '), E('strong', {}, fmt(s.total_current, 1) + ' A') ]),
				E('span', {}, [ E('small', { 'style': 'opacity:0.7;' }, _('Total Energy') + ': '), E('strong', {}, fmt(s.total_energy, 2) + ' kWh') ])
			]);
			bar.appendChild(info);
		} else {
			bar.appendChild(E('span', { 'style': 'opacity:0.75;' }, _('Unable to reach open-pdud service over ubus.')));
		}

		bar.appendChild(E('a', {
			'href': targetUrl,
			'class': 'cbi-button cbi-button-apply',
			'style': 'font-weight:600;text-decoration:none;'
		}, _('Open Outlet Control') + ' →'));

		return bar;
	}
});
