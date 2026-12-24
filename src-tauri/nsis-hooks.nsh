!macro NSIS_HOOK_POSTINSTALL
  IfFileExists "$INSTDIR\NikNote.exe" create_product_exe 0
  IfFileExists "$INSTDIR\niknote.exe" create_package_exe 0
  Goto niknote_shortcut_done

  create_product_exe:
    CreateShortCut "$DESKTOP\NikNote.lnk" "$INSTDIR\NikNote.exe" "" "$INSTDIR\NikNote.exe" 0
    Goto niknote_shortcut_done

  create_package_exe:
    CreateShortCut "$DESKTOP\NikNote.lnk" "$INSTDIR\niknote.exe" "" "$INSTDIR\niknote.exe" 0

  niknote_shortcut_done:
!macroend

!macro NSIS_HOOK_PREUNINSTALL
  Delete "$DESKTOP\NikNote.lnk"
!macroend
