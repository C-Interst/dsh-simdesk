window.__ModuleLoader__.load({
	id: 'dsh-simdesk',
	factory: (require) => {
		var module = { exports: {} };
		var exports = module.exports;
		var React = require('react');
		var h = React.createElement;
		var PANEL_ID = 'simdesk';

		function SimdeskIcon({ size }) {
			return h('svg', { 'data-dsh-panel-entry': PANEL_ID, viewBox: '0 0 16 16', width: size, height: size, fill: 'none', stroke: 'currentColor', strokeWidth: 1.3, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': 'true' },
				h('rect', { x: 2, y: 2.5, width: 12, height: 11, rx: 1.5 }),
				h('path', { d: 'M2 6.5h12M6.5 6.5v7' }))
		}

		function SimdeskPanel() {
			return h('div', { 'data-dsh-simdesk-view': '', 'data-dsh-plugin': 'simdesk', style: { display: 'flex', flex: 1, minHeight: 0, minWidth: 0, flexDirection: 'column' } },
				h('iframe', { title: '仿真总台', src: '/api/simdesk/app', style: { border: 0, display: 'block', flex: 1, minHeight: 0, minWidth: 0, width: '100%', height: '100%', background: '#0f1419' } }))
		}

		function apply(ctx) {
			var slots = ctx.slots;
			var disposers = [];
			disposers.push(slots.inject('sidebar.panellist', function () {
				return slots.register({ name: 'sidebar.panellist', id: PANEL_ID, order: 120, label: function () { return '仿真总台' } }, SimdeskIcon)
			}));
			disposers.push(slots.inject('main', function () {
				return slots.register({ name: 'main', key: PANEL_ID }, SimdeskPanel)
			}));
			ctx.effect(function () { return function () { for (var i = 0; i < disposers.length; i++) { try { disposers[i]() } catch (e) {} } } }, 'simdesk: slots');
		}

		exports.inject = ['slots'];
		exports.apply = apply;
		return module.exports;
	}
});
