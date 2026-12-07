document.getElementById("pairing-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const input = document.getElementById("pairing-code");
  const status = document.getElementById("status");
  const pairingSecret = input.value.trim().toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(pairingSecret)) {
    status.textContent = "앱에서 복사한 64자리 연결 코드를 입력해 주세요.";
    return;
  }
  try {
    await chrome.storage.local.setAccessLevel({ accessLevel: "TRUSTED_CONTEXTS" });
    await chrome.storage.local.set({ pairingSecret });
    input.value = "";
    status.textContent = "저장했습니다. 앱을 실행하면 연결을 확인합니다. 앱의 확장 연결 상태를 확인하세요.";
    await chrome.runtime.sendMessage({ type: "poll" });
  } catch {
    status.textContent = "연결 코드를 저장하지 못했습니다. 확장 프로그램을 새로고침한 뒤 다시 시도해 주세요.";
  }
});

const volumeInput = document.getElementById("start-volume");
const volumeStatus = document.getElementById("volume-status");
chrome.storage.local.get("startVolume").then(({ startVolume }) => {
  volumeInput.value = startVolume ?? "";
  volumeInput.disabled = false;
  document.getElementById("save-volume").disabled = false;
}).catch(() => { volumeStatus.textContent = "시작 음량을 불러오지 못했습니다."; });

document.getElementById("volume-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  try {
    if (volumeInput.value === "") await chrome.storage.local.remove("startVolume");
    else await chrome.storage.local.set({ startVolume: volumeInput.valueAsNumber });
    volumeStatus.textContent = "다음에 자동으로 여는 방송부터 적용됩니다.";
  } catch {
    volumeStatus.textContent = "시작 음량을 저장하지 못했습니다.";
  }
});
