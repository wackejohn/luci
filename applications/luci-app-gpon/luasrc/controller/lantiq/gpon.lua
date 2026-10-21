--[[
LuCI - Lua Configuration Interface

Copyright 2011 Ralph Hempel <ralph.hempel@lantiq.com>

Licensed under the Apache License, Version 2.0 (the "License");
you may not use this file except in compliance with the License.
You may obtain a copy of the License at

	http://www.apache.org/licenses/LICENSE-2.0

]]--
module("luci.controller.lantiq.gpon", package.seeall)
require("luci.tools.gpon")
require("luci.util")

function index()
	-- #MODERN-LUCI(1/2): `luci.i18n.loadc()` was REMOVED from LuCI; there are 0 hits for
	-- it anywhere in the luci feed (i18n.lua provides only setlanguage/translate/
	-- translatef/dump). It is the FIRST statement of index(), which runs at MENU-BUILD
	-- time, so leaving it in makes the ENTIRE GPON MENU SILENTLY DISAPPEAR rather than
	-- erroring on a page. Catalogue loading is implicit in modern LuCI, so dropping the
	-- call is behaviour-preserving. Everything else in this file is byte-identical to
	-- the live unit (md5-verified 2026-09-03).
	local i18n = luci.i18n.translate
	entry({"admin", "gpon"}, alias("admin", "gpon", "config-onu"), i18n("GPON"), 80).index = true
	entry({"admin", "gpon", "config-onu"}, cbi("lantiq/gpon-config-onu"), i18n("互操作兼容配置"), 30).index = true
	entry({"admin", "gpon", "config-goi"}, cbi("lantiq/gpon-config-ipaddr"), i18n("IP/MAC地址配置"), 40).index = true
	entry({"admin", "gpon", "config-cal"}, cbi("lantiq/gpon-config-cal"), i18n("校准信息配置"), 50).index = true
	entry({"admin", "gpon", "config-info"}, call("action_information"), i18n("模块信息"), 60).index = true
end

function action_information()
	luci.template.render("lantiq/gpon-gtc-info")
end

