#!/bin/bash
# Based on electron-builder default after-install.tpl
# https://github.com/electron-userland/electron-builder/blob/master/packages/app-builder-lib/templates/linux/after-install.tpl
# Extended to also install calendorio-serve.

install_executable() {
    local name="$1"
    local target="/opt/${sanitizedProductName}/$name"

    if type update-alternatives >/dev/null 2>&1; then
        if [ -L "/usr/bin/$name" -a -e "/usr/bin/$name" -a "$(readlink "/usr/bin/$name")" != "/etc/alternatives/$name" ]; then
            rm -f "/usr/bin/$name"
        fi
        update-alternatives --install "/usr/bin/$name" "$name" "$target" 100 || ln -sf "$target" "/usr/bin/$name"
    else
        ln -sf "$target" "/usr/bin/$name"
    fi
}

install_executable "${executable}"
install_executable "calendorio-serve"

# ── Chrome sandbox permissions ──

if ! { [[ -L /proc/self/ns/user ]] && unshare --user true; }; then
    chmod 4755 '/opt/${sanitizedProductName}/chrome-sandbox' || true
else
    chmod 0755 '/opt/${sanitizedProductName}/chrome-sandbox' || true
fi

# ── Desktop/MIME database updates ──

if hash update-mime-database 2>/dev/null; then
    update-mime-database /usr/share/mime || true
fi

if hash update-desktop-database 2>/dev/null; then
    update-desktop-database /usr/share/applications || true
fi

# ── AppArmor profile (Ubuntu 24+) ──

if apparmor_status --enabled > /dev/null 2>&1; then
  APPARMOR_PROFILE_SOURCE='/opt/${sanitizedProductName}/resources/apparmor-profile'
  APPARMOR_PROFILE_TARGET='/etc/apparmor.d/${executable}'
  if apparmor_parser --skip-kernel-load --debug "$APPARMOR_PROFILE_SOURCE" > /dev/null 2>&1; then
    cp -f "$APPARMOR_PROFILE_SOURCE" "$APPARMOR_PROFILE_TARGET"
    if ! { [ -x '/usr/bin/ischroot' ] && /usr/bin/ischroot; } && hash apparmor_parser 2>/dev/null; then
      apparmor_parser --replace --write-cache --skip-read-cache "$APPARMOR_PROFILE_TARGET"
    fi
  else
    echo "Skipping the installation of the AppArmor profile as this version of AppArmor does not seem to support the bundled profile"
  fi
fi
