#!/bin/bash
# Based on electron-builder default after-remove.tpl
# https://github.com/electron-userland/electron-builder/blob/master/packages/app-builder-lib/templates/linux/after-remove.tpl
# Extended to also remove calendorio-serve.

remove_executable() {
    local name="$1"

    if type update-alternatives >/dev/null 2>&1; then
        update-alternatives --remove "$name" "/usr/bin/$name"
    else
        rm -f "/usr/bin/$name"
    fi
}

remove_executable "${executable}"
remove_executable "calendorio-serve"

# ── AppArmor profile ──

APPARMOR_PROFILE_DEST='/etc/apparmor.d/${executable}'
if [ -f "$APPARMOR_PROFILE_DEST" ]; then
  rm -f "$APPARMOR_PROFILE_DEST"
fi
