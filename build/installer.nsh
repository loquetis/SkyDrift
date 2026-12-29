!macro customInit
  ; Upgrade older SkyDrift installs in place and remove a leftover copy
  ; so v1.0.x audio cannot keep playing beside the new build.
  ReadRegStr $0 HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\com.skydrift.game" "UninstallString"
  ${If} $0 != ""
    ExecWait '"$0" /S _?=$INSTDIR'
  ${EndIf}
!macroend

!macro customInstall
  RMDir /r "$APPDATA\SkyDrift\Cache"
  RMDir /r "$APPDATA\SkyDrift\Code Cache"
  RMDir /r "$APPDATA\SkyDrift\GPUCache"
  RMDir /r "$LOCALAPPDATA\SkyDrift\Cache"
!macroend
