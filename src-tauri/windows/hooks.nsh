; 앱 이름(productName)이 바뀌면 윈도우는 다른 프로그램으로 보고 새 폴더에 설치한다.
; 그래서 예전 이름으로 설치한 것을 지운다. 데이터는 identifier로 정한 폴더에 있어 그대로 남는다.
; 한 번이라도 릴리스한 이름은 모두 NSIS_HOOK_POSTINSTALL에 적는다. 지금 이름과 같은 줄은 컴파일할 때 빠진다.
!macro RemoveFormerInstall FORMERNAME
  !if "${FORMERNAME}" != "${PRODUCTNAME}"
    ReadRegStr $R0 HKCU "${WINDOWSUNINSTKEY}\${FORMERNAME}" "UninstallString"
    ReadRegStr $R1 HKCU "${WINDOWSUNINSTKEY}\${FORMERNAME}" "MainBinaryName"
    ; 이름만 같은 남의 프로그램은 건드리지 않는다.
    ${If} $R0 != ""
    ${AndIf} $R1 == "${MAINBINARYNAME}.exe"
      StrCpy $R0 $R0 -1 1 ; 따옴표를 벗긴다
      ${GetParent} $R0 $R1
      ${If} $R1 != $INSTDIR
        ; 앱 안에서 업데이트할 때는 설치 프로그램이 바로가기를 만들지 않는다. 쓰던 바로가기를 새 이름으로 바꿔 준다.
        ${If} ${FileExists} "$DESKTOP\${FORMERNAME}.lnk"
          CreateShortcut "$DESKTOP\${PRODUCTNAME}.lnk" "$INSTDIR\${MAINBINARYNAME}.exe"
          !insertmacro SetLnkAppUserModelId "$DESKTOP\${PRODUCTNAME}.lnk"
        ${EndIf}
        ${If} ${FileExists} "$SMPROGRAMS\${FORMERNAME}.lnk"
          CreateShortcut "$SMPROGRAMS\${PRODUCTNAME}.lnk" "$INSTDIR\${MAINBINARYNAME}.exe"
          !insertmacro SetLnkAppUserModelId "$SMPROGRAMS\${PRODUCTNAME}.lnk"
        ${EndIf}
        ExecWait '"$R0" /S _?=$R1' ; _?=는 끝날 때까지 기다리게 한다. 대신 제거 프로그램 자신은 남는다
        Delete "$R0"
        RMDir "$R1"
      ${EndIf}
    ${EndIf}
  !endif
!macroend

!macro NSIS_HOOK_POSTINSTALL
  !insertmacro RemoveFormerInstall "SuperApp"
  !insertmacro RemoveFormerInstall "Onchae"
!macroend
