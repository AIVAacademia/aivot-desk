; Menú contextual de Windows: clic derecho en una carpeta (o dentro de ella) → «Ordenar con AIVOT»
!macro customInstall
  WriteRegStr HKCU "Software\Classes\Directory\Background\shell\AIVOTDesk" "" "Ordenar con AIVOT"
  WriteRegStr HKCU "Software\Classes\Directory\Background\shell\AIVOTDesk" "Icon" "$INSTDIR\${APP_EXECUTABLE_FILENAME},0"
  WriteRegStr HKCU "Software\Classes\Directory\Background\shell\AIVOTDesk\command" "" '"$INSTDIR\${APP_EXECUTABLE_FILENAME}" --organize "%V"'
  WriteRegStr HKCU "Software\Classes\Directory\shell\AIVOTDesk" "" "Ordenar con AIVOT"
  WriteRegStr HKCU "Software\Classes\Directory\shell\AIVOTDesk" "Icon" "$INSTDIR\${APP_EXECUTABLE_FILENAME},0"
  WriteRegStr HKCU "Software\Classes\Directory\shell\AIVOTDesk\command" "" '"$INSTDIR\${APP_EXECUTABLE_FILENAME}" --organize "%1"'
!macroend

!macro customUnInstall
  DeleteRegKey HKCU "Software\Classes\Directory\Background\shell\AIVOTDesk"
  DeleteRegKey HKCU "Software\Classes\Directory\shell\AIVOTDesk"
!macroend
