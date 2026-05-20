# Source this before running cordova commands:
#   source cordova/env.fish

set -gx ANDROID_HOME /opt/android-sdk
set -gx ANDROID_SDK_ROOT /opt/android-sdk
fish_add_path /opt/android-sdk/cmdline-tools/latest/bin
fish_add_path /opt/android-sdk/platform-tools
