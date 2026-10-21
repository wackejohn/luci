# LuCI GPON configuration pages — HARVESTED FROM THE LIVE UNIT, not written here.
#
# ⛔ PROVENANCE IS THE WHOLE POINT OF THIS PACKAGE. All six files under luasrc/ are
#    byte-identical to /usr/lib/lua/luci/... on the live MA5671A (md5-verified against the
#    device 2026-09-03), except for two clearly-marked `#MODERN-LUCI` edits that are required
#    because the APIs they call were removed from LuCI. Full record:
#    port_scoping/USERLAND_PROVENANCE_2026-09-03.md
#
# ⛔ DO NOT SUBSTITUTE THE AUTHOR'S NEWER JS VERSION. It exists (unpacked/chinese_build_19.07/
#    ships menu.d/luci-mod-gpon.json + JS views) and is superficially more attractive — modern
#    dispatch, English titles, no compat shims. It is REJECTED on purpose: that build is
#    co-designed with MODIFIED mod_onu/mod_optic drivers and a different kernel (its own
#    changelog, 2026.07.14: "ported foreign users' modifications to omcid, mod_onu, mod_optic";
#    2026.08.14 kernel 3.10.108 vs the live unit's 3.10.49). Our drivers are faithful to the
#    7.5.1 oracle, so a UI co-designed against different drivers is the wrong donor.
#
# ⚠ THIS APP DRIVES THE HARDWARE THROUGH THE VENDOR SHELL SCRIPTS, BY FIELD POSITION.
#   It shells out to /opt/lantiq/bin/{config_onu.sh,system_info.sh,vlan_debug.sh,
#   goi_store_uboot.sh,onu,optic} and slices their stdout positionally. Those scripts are the
#   V-LIVE set shipped via openwrt/files/. ⇒ Changing a CLI verb's OUTPUT FIELD ORDER breaks
#   this UI silently. See port_scoping/USERLAND_PROVENANCE_2026-09-03.md §5 for why the
#   extension-less V-LATEST names (`config_onu`) must NOT be substituted for these.

include $(TOPDIR)/rules.mk

LUCI_TITLE:=GPON ONU configuration (Lantiq/MA5671A)
LUCI_DESCRIPTION:=Interop, IP/MAC and optic-calibration pages for the Lantiq GPON ONU stack, \
	as shipped on the live MA5671A. Legacy Lua CBI, so it needs luci-compat.
# luci-compat provides luci.cbi and the CBI widget classes this app uses; luci.mk adds
# +luci-lua-runtime automatically for any package carrying luasrc/ (feeds/luci/luci.mk:151-153),
# so it is deliberately NOT listed here.
# +gpon-stack-config pulls gpon-stack-bin and the three kmods transitively (#325), so menuconfig
# cannot select this page without the userland it drives.
LUCI_DEPENDS:=+luci-base +luci-compat +gpon-stack-config
LUCI_PKGARCH:=all

PKG_LICENSE:=Apache-2.0
PKG_MAINTAINER:=MA5671A OpenWrt port

# Absolute include: this package lives in package/, not inside the luci feed, so the
# feed-relative `include ../../luci.mk` used by in-feed apps cannot work here.
include $(TOPDIR)/feeds/luci/luci.mk

# call BuildPackage - OpenWrt buildroot signature
