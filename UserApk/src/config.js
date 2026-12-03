// Debug build (Metro, `__DEV__`): the PC's backend over USB: `adb reverse tcp:5000 tcp:5000` makes the phone's localhost:5000 reach the PC.
// (A Wi-Fi IP such as http://192.168.1.15:5000 also works when the PC's firewall allows port 5000 and both are on one network.)
// Release build: the deployed server.
const DEV_API = 'http://localhost:5000/api/v1';
const DEPLOYED_API = 'http://187.127.165.150:5200/api/v1';
export const API_URL = __DEV__ ? DEV_API : DEPLOYED_API;
