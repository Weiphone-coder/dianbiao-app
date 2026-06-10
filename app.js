import { app } from 'nitron'

app.init({
  name: "电表识别",
  packageId: "com.meter.app",
  version: "3.0.0",
  entry: "index.html",
  orientation: "portrait",
  statusBar: true,
  permissions: [
    "INTERNET",
    "CAMERA",
    "READ_EXTERNAL_STORAGE",
    "WRITE_EXTERNAL_STORAGE"
  ]
})
