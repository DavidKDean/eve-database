!macro customUnInstall
  ${ifNot} ${isUpdated}
    SetShellVarContext current
    ClearErrors
    ExecWait '"$INSTDIR\${APP_EXECUTABLE_FILENAME}" --uninstall-model-packs' $0
    ${If} ${Errors}
    ${OrIf} $0 != 0
      MessageBox MB_OK|MB_ICONSTOP "EVE Database could not clean up the model packs. Close the app and check that the model packs drive is connected, then try again." /SD IDOK
      SetErrorLevel 2
      Abort
    ${EndIf}
    RMDir /r "$LOCALAPPDATA\eve-database-electron-updater"
    ${if} $installMode == "all"
      SetShellVarContext all
    ${endIf}
  ${endIf}
!macroend
