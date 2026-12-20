//go:build windows

package main

import "golang.org/x/sys/windows/registry"

// readPlatformOSVersion reads Windows' version from the registry (no helper started, so no console window and
// nothing to wait on): the build, its update number and the release name ("23H2").
func readPlatformOSVersion() string {
	k, err := registry.OpenKey(registry.LOCAL_MACHINE, `SOFTWARE\Microsoft\Windows NT\CurrentVersion`, registry.QUERY_VALUE)
	if err != nil {
		return ""
	}
	defer k.Close()
	build, _, _ := k.GetStringValue("CurrentBuildNumber")
	if build == "" {
		build, _, _ = k.GetStringValue("CurrentBuild")
	}
	ubr, _, _ := k.GetIntegerValue("UBR")
	display, _, _ := k.GetStringValue("DisplayVersion")
	if display == "" {
		display, _, _ = k.GetStringValue("ReleaseId")
	}
	return windowsVersionFrom(build, ubr, display)
}
