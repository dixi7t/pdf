; Statement Studio portable launcher (replaces electron-builder's templates/nsis/portable.nsi; see scripts/build-win.mjs).
;
; electron-builder's own launcher unpacks the whole app (~350 MB) into %TEMP% on EVERY start, waits for the app,
; then deletes it again, so every start is slow. This one unpacks once per build into
;   %LOCALAPPDATA%\Statement Studio\<UNPACK_DIR_NAME>        (UNPACK_DIR_NAME = app-<app version>-<page sha>)
; and from then on starts the app from there straight away. Older builds' folders are removed.
!include "common.nsh"
!include "extractAppPackage.nsh"

CRCCheck off
WindowIcon Off
AutoCloseWindow True
RequestExecutionLevel ${REQUEST_EXECUTION_LEVEL}

Var appRoot
Var appDir

Function .onInit
  StrCpy $appRoot "$LOCALAPPDATA\Statement Studio"
  StrCpy $appDir "$appRoot\${UNPACK_DIR_NAME}"
  ; Already unpacked: no splash, start at once.
  ${If} ${FileExists} "$appDir\${APP_EXECUTABLE_FILENAME}"
  ${AndIf} ${FileExists} "$appDir\.complete"
    SetSilent silent
  ${Else}
    !ifndef SPLASH_IMAGE
      SetSilent silent
    !endif
  ${EndIf}
  !insertmacro check64BitAndSetRegView
FunctionEnd

Function .onGUIInit
  InitPluginsDir
  !ifdef SPLASH_IMAGE
    File /oname=$PLUGINSDIR\splash.bmp "${SPLASH_IMAGE}"
    BgImage::SetBg $PLUGINSDIR\splash.bmp
    BgImage::Redraw
  !endif
FunctionEnd

Section
  !ifdef SPLASH_IMAGE
    HideWindow
  !endif

  ${IfNot} ${FileExists} "$appDir\.complete"
    InitPluginsDir
    RMDir /r "$appDir"
    RMDir /r "$appDir.part"
    CreateDirectory "$appDir.part"

    !ifdef COMPRESS
      SetCompress off
    !endif
    Var /GLOBAL packageArch
    !insertmacro identify_package
    !insertmacro compute_files_for_current_arch
    !ifdef COMPRESS
      SetCompress "${COMPRESS}"
    !endif

    ; Unpack straight into the final place (no second copy), then mark it complete.
    SetOutPath "$appDir.part"
    Nsis7z::Extract "$PLUGINSDIR\app-$packageArch.7z"
    SetOutPath "$appRoot"
    Rename "$appDir.part" "$appDir"
    FileOpen $0 "$appDir\.complete" w
    FileClose $0
    Delete "$PLUGINSDIR\app-$packageArch.7z"

    ; Remove folders of older builds (skipped quietly if one is still running).
    FindFirst $1 $2 "$appRoot\app-*"
    ${DoWhile} $2 != ""
      ${If} $2 != "${UNPACK_DIR_NAME}"
        RMDir /r "$appRoot\$2"
      ${EndIf}
      FindNext $1 $2
    ${Loop}
    FindClose $1
  ${EndIf}

  System::Call 'Kernel32::SetEnvironmentVariable(t, t)i ("PORTABLE_EXECUTABLE_DIR", "$EXEDIR").r0'
  System::Call 'Kernel32::SetEnvironmentVariable(t, t)i ("PORTABLE_EXECUTABLE_FILE", "$EXEPATH").r0'
  System::Call 'Kernel32::SetEnvironmentVariable(t, t)i ("PORTABLE_EXECUTABLE_APP_FILENAME", "${APP_FILENAME}").r0'
  ${StdUtils.GetAllParameters} $R0 0

  !ifdef SPLASH_IMAGE
    BgImage::Destroy
  !endif

  ; Start the app and let this launcher exit (the unpacked folder stays for next time).
  SetOutPath "$appDir"
  Exec '"$appDir\${APP_EXECUTABLE_FILENAME}" $R0'
SectionEnd
