!macro customInit
  !ifdef APP_64_NAME
    ${StdUtils.GetParameter} $0 "package-file" ""
    StrCmp $0 "" check_adjacent_package
    MessageBox MB_OK|MB_ICONSTOP "Setup only uses its matching package beside the Setup file." /SD IDOK
    SetErrorLevel 2
    Quit

    check_adjacent_package:
    IfFileExists "$EXEDIR\${APP_64_NAME}" package_found
    MessageBox MB_OK|MB_ICONSTOP "Place ${APP_64_NAME} next to Setup and try again." /SD IDOK
    SetErrorLevel 2
    Quit

    package_found:
    ${StdUtils.HashFile} $0 "SHA2-512" "$EXEDIR\${APP_64_NAME}"
    StrCmp $0 "${APP_64_HASH}" package_verified
    MessageBox MB_OK|MB_ICONSTOP "The installer package is incomplete or belongs to a different Setup version." /SD IDOK
    SetErrorLevel 3
    Quit

    package_verified:
  !endif
!macroend
