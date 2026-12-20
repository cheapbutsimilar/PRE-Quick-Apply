; PRE Quick Apply — Windows installer (NSIS 3)
;
; Build (Windows or Linux, after `npm run build`):
;   makensis -DVERSION=1.2.3 -DSRC_DIR=..\dist -DOUT_FILE=..\release\PRE-Quick-Apply_1.2.3_setup.exe installer\pre-quick-apply.nsi
;   (or simply: npm run installer)
;
; What it does:
;   • copies the built CEP extension to %APPDATA%\Adobe\CEP\extensions\PRE-Quick-Apply,
;     replacing any previous version (a dev junction from `npm run link` is unlinked, never followed)
;   • sets PlayerDebugMode = 1 in HKCU\Software\Adobe\CSXS.9 … CSXS.13 so the unsigned panel loads
;   • registers an uninstaller under "Apps & features"
;   • per-user, no admin rights / UAC prompt; supports silent mode: setup.exe /S
;     (used by the in-panel 1-click updater)

Unicode true
SetCompressor /SOLID lzma
RequestExecutionLevel user
ManifestDPIAware true

!ifndef VERSION
  !define VERSION "0.0.0"
!endif
!ifndef SRC_DIR
  !define SRC_DIR "..\dist"
!endif
!ifndef OUT_FILE
  !define OUT_FILE "PRE-Quick-Apply_${VERSION}_setup.exe"
!endif

!define APP_NAME      "PRE Quick Apply"
!define APP_ID        "PRE-Quick-Apply"
!define BUNDLE_ID     "com.prequickapply.panel"
!define PUBLISHER     "PRE Quick Apply"
!define REPO_URL      "https://github.com/cheapbutsimilar/PRE-Quick-Apply"
!define EXT_ROOT      "$APPDATA\Adobe\CEP\extensions"
!define UNINST_KEY    "Software\Microsoft\Windows\CurrentVersion\Uninstall\${APP_ID}"
!define FILE_ATTRIBUTE_REPARSE_POINT 0x400

!include "MUI2.nsh"
!include "LogicLib.nsh"
!include "FileFunc.nsh"

Name "${APP_NAME} ${VERSION}"
OutFile "${OUT_FILE}"
InstallDir "${EXT_ROOT}\${APP_ID}"
ShowInstDetails show
ShowUninstDetails show
BrandingText "${APP_NAME} ${VERSION}"

VIProductVersion "${VERSION}.0"
VIAddVersionKey "ProductName" "${APP_NAME}"
VIAddVersionKey "ProductVersion" "${VERSION}"
VIAddVersionKey "FileVersion" "${VERSION}"
VIAddVersionKey "FileDescription" "${APP_NAME} installer for Adobe Premiere Pro"
VIAddVersionKey "LegalCopyright" "${PUBLISHER}"

!define MUI_ABORTWARNING
!define MUI_FINISHPAGE_TITLE "${APP_NAME} is installed"
!define MUI_FINISHPAGE_TEXT "Restart Premiere Pro and press Shift+C in the Timeline. You can also open$\r$\n$\r$\n    Window > Extensions > PRE Quick Apply"
!define MUI_FINISHPAGE_LINK "Release notes"
!define MUI_FINISHPAGE_LINK_LOCATION "${REPO_URL}/releases"

!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "English"
!insertmacro MUI_LANGUAGE "Korean"

; Remove an extension folder. A junction / symlink (e.g. from `npm run link`) is only
; unlinked — RMDir /r is never run on a reparse point, so a dev checkout is never touched.
!macro RemoveExtensionDir DIR
  ${If} ${FileExists} "${DIR}\*.*"
    System::Call 'kernel32::GetFileAttributesW(w "${DIR}") i .r0'
    IntOp $0 $0 & ${FILE_ATTRIBUTE_REPARSE_POINT}
    ${If} $0 <> 0
      DetailPrint "Unlinking ${DIR}"
      RMDir "${DIR}"
    ${Else}
      DetailPrint "Removing ${DIR}"
      RMDir /r "${DIR}"
    ${EndIf}
  ${EndIf}
!macroend

; Allow unsigned CEP extensions for every CSXS runtime Premiere 2019 → 2026 ships with.
!macro SetPlayerDebugMode
  WriteRegStr HKCU "Software\Adobe\CSXS.9"  "PlayerDebugMode" "1"
  WriteRegStr HKCU "Software\Adobe\CSXS.10" "PlayerDebugMode" "1"
  WriteRegStr HKCU "Software\Adobe\CSXS.11" "PlayerDebugMode" "1"
  WriteRegStr HKCU "Software\Adobe\CSXS.12" "PlayerDebugMode" "1"
  WriteRegStr HKCU "Software\Adobe\CSXS.13" "PlayerDebugMode" "1"
!macroend

Section "Install" SecMain
  SectionIn RO
  SetShellVarContext current
  SetOverwrite on

  ; Clean replace: previous install + legacy folder name used by `npm run link -- --copy`.
  !insertmacro RemoveExtensionDir "$INSTDIR"
  !insertmacro RemoveExtensionDir "${EXT_ROOT}\${BUNDLE_ID}"

  SetOutPath "$INSTDIR"
  File /r "${SRC_DIR}\*.*"

  !insertmacro SetPlayerDebugMode
  DetailPrint "PlayerDebugMode = 1 (CSXS.9 - CSXS.13)"

  WriteUninstaller "$INSTDIR\uninstall.exe"
  WriteRegStr   HKCU "${UNINST_KEY}" "DisplayName"     "${APP_NAME}"
  WriteRegStr   HKCU "${UNINST_KEY}" "DisplayVersion"  "${VERSION}"
  WriteRegStr   HKCU "${UNINST_KEY}" "Publisher"       "${PUBLISHER}"
  WriteRegStr   HKCU "${UNINST_KEY}" "URLInfoAbout"    "${REPO_URL}"
  WriteRegStr   HKCU "${UNINST_KEY}" "InstallLocation" "$INSTDIR"
  WriteRegStr   HKCU "${UNINST_KEY}" "UninstallString" '"$INSTDIR\uninstall.exe"'
  WriteRegStr   HKCU "${UNINST_KEY}" "QuietUninstallString" '"$INSTDIR\uninstall.exe" /S'
  WriteRegDWORD HKCU "${UNINST_KEY}" "NoModify" 1
  WriteRegDWORD HKCU "${UNINST_KEY}" "NoRepair" 1
  ${GetSize} "$INSTDIR" "/S=0K" $0 $1 $2
  IntFmt $0 "0x%08X" $0
  WriteRegDWORD HKCU "${UNINST_KEY}" "EstimatedSize" "$0"
SectionEnd

Section "Uninstall"
  SetShellVarContext current
  ; PlayerDebugMode is left as-is: other unsigned extensions may rely on it.
  RMDir /r "$INSTDIR"
  DeleteRegKey HKCU "${UNINST_KEY}"
SectionEnd
