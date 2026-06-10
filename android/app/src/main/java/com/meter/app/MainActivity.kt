package com.meter.app

import android.Manifest
import android.annotation.SuppressLint
import android.content.Intent
import android.content.SharedPreferences
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.MediaStore
import android.view.KeyEvent
import android.view.View
import android.view.WindowManager
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.EditText
import android.widget.Toast
import androidx.activity.ComponentActivity
import androidx.appcompat.app.AlertDialog
import androidx.core.content.FileProvider
import androidx.core.view.WindowCompat
import java.io.File
import java.io.IOException
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

class MainActivity : ComponentActivity() {

    private lateinit var webView: WebView
    private lateinit var prefs: SharedPreferences

    private var filePathCallback: ValueCallback<Array<Uri>>? = null
    private var cameraPhotoUri: Uri? = null

    companion object {
        private const val PREFS_NAME = "meter_prefs"
        private const val KEY_DEV_URL = "dev_server_url"
        private const val DEFAULT_DEV_URL = "file:///android_asset/index.html"
        private const val REQUEST_CODE_FILE_CHOOSER = 1001
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        prefs = getSharedPreferences(PREFS_NAME, MODE_PRIVATE)

        WindowCompat.setDecorFitsSystemWindows(window, false)
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)

        webView = WebView(this).apply {
            settings.apply {
                javaScriptEnabled = true
                domStorageEnabled = true
                allowFileAccess = false
                allowContentAccess = false
                databaseEnabled = true
                mediaPlaybackRequiresUserGesture = false
                mixedContentMode = WebSettings.MIXED_CONTENT_ALWAYS_ALLOW
                cacheMode = WebSettings.LOAD_DEFAULT
                useWideViewPort = true
                loadWithOverviewMode = true
                setSupportZoom(false)
                displayZoomControls = false
            }

            WebView.setWebContentsDebuggingEnabled(true)

            webViewClient = MeterWebViewClient()
            webChromeClient = MeterWebChromeClient()

            overScrollMode = View.OVER_SCROLL_NEVER
            isVerticalScrollBarEnabled = false
            isHorizontalScrollBarEnabled = false
        }

        setContentView(webView)

        requestPermissions()
        loadDevServer()
    }

    private fun loadDevServer() {
        val url = prefs.getString(KEY_DEV_URL, DEFAULT_DEV_URL) ?: DEFAULT_DEV_URL
        webView.loadUrl(url)
        Toast.makeText(this, "加载: $url", Toast.LENGTH_LONG).show()
    }

    fun showUrlDialog() {
        val currentUrl = prefs.getString(KEY_DEV_URL, DEFAULT_DEV_URL) ?: DEFAULT_DEV_URL
        val input = EditText(this)
        input.setText(currentUrl)
        input.selectAll()

        AlertDialog.Builder(this)
            .setTitle("设置页面地址")
            .setMessage("默认加载内置离线页面\n调试时输入 dev server 地址:\nhttp://你的电脑IP:3000")
            .setView(input)
            .setPositiveButton("连接") { _, _ ->
                val newUrl = input.text.toString().trim()
                if (newUrl.isNotEmpty()) {
                    prefs.edit().putString(KEY_DEV_URL, newUrl).apply()
                    loadDevServer()
                }
            }
            .setNeutralButton("恢复默认") { _, _ ->
                prefs.edit().remove(KEY_DEV_URL).apply()
                loadDevServer()
            }
            .setNegativeButton("取消", null)
            .show()
    }

    private fun requestPermissions() {
        val needed = mutableListOf<String>()

        if (checkSelfPermission(Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED) {
            needed.add(Manifest.permission.CAMERA)
        }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            if (checkSelfPermission(Manifest.permission.READ_MEDIA_IMAGES) != PackageManager.PERMISSION_GRANTED) {
                needed.add(Manifest.permission.READ_MEDIA_IMAGES)
            }
        } else {
            if (checkSelfPermission(Manifest.permission.READ_EXTERNAL_STORAGE) != PackageManager.PERMISSION_GRANTED) {
                needed.add(Manifest.permission.READ_EXTERNAL_STORAGE)
            }
        }

        if (needed.isNotEmpty()) {
            requestPermissions(needed.toTypedArray(), 0)
        }
    }

    @Suppress("DEPRECATION")
    override fun onRequestPermissionsResult(
        requestCode: Int,
        permissions: Array<out String>,
        grantResults: IntArray
    ) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults)
        webView.reload()
    }

    override fun onKeyDown(keyCode: Int, event: KeyEvent?): Boolean {
        if (keyCode == KeyEvent.KEYCODE_BACK && webView.canGoBack()) {
            webView.goBack()
            return true
        }
        return super.onKeyDown(keyCode, event)
    }

    // ================================================================
    // WebViewClient
    // ================================================================
    inner class MeterWebViewClient : WebViewClient() {
        override fun shouldOverrideUrlLoading(view: WebView?, request: WebResourceRequest?): Boolean {
            val url = request?.url?.toString() ?: return false
            if (!url.startsWith("http://10.0.2.2") &&
                !url.startsWith("http://localhost") &&
                !url.startsWith("http://192.168.") &&
                !url.startsWith("file:///android_asset") &&
                !url.startsWith("https://")
            ) {
                try {
                    startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url)))
                } catch (_: Exception) {}
                return true
            }
            return false
        }

        override fun onReceivedError(
            view: WebView?,
            request: WebResourceRequest?,
            error: WebResourceError?
        ) {
            if (request?.isForMainFrame == true) {
                Toast.makeText(
                    this@MainActivity,
                    "页面加载失败，请点右上角🔧修改地址",
                    Toast.LENGTH_LONG
                ).show()
            }
        }
    }

    // ================================================================
    // WebChromeClient
    // ================================================================
    inner class MeterWebChromeClient : WebChromeClient() {

        override fun onShowFileChooser(
            webView: WebView?,
            filePathCallback: ValueCallback<Array<Uri>>?,
            fileChooserParams: FileChooserParams?
        ): Boolean {
            this@MainActivity.filePathCallback?.onReceiveValue(null)
            this@MainActivity.filePathCallback = filePathCallback

            var cameraIntent: Intent? = null
            try {
                cameraIntent = Intent(MediaStore.ACTION_IMAGE_CAPTURE)
                val photoFile = createImageFile()
                val photoUri = FileProvider.getUriForFile(
                    this@MainActivity,
                    "${packageName}.fileprovider",
                    photoFile
                )
                cameraPhotoUri = photoUri
                cameraIntent.putExtra(MediaStore.EXTRA_OUTPUT, photoUri)
                cameraIntent.addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION)
            } catch (_: Exception) {}

            val galleryIntent = Intent(Intent.ACTION_GET_CONTENT).apply {
                addCategory(Intent.CATEGORY_OPENABLE)
                type = "image/*"
                putExtra(Intent.EXTRA_ALLOW_MULTIPLE, fileChooserParams?.mode ==
                    FileChooserParams.MODE_OPEN_MULTIPLE)
            }

            val chooserTitle = fileChooserParams?.title?.toString() ?: "选择图片"
            val chooserIntent = Intent(Intent.ACTION_CHOOSER).apply {
                putExtra(Intent.EXTRA_INTENT, galleryIntent)
                putExtra(Intent.EXTRA_TITLE, chooserTitle)
                if (cameraIntent != null) {
                    putExtra(Intent.EXTRA_INITIAL_INTENTS, arrayOf(cameraIntent))
                }
            }

            startActivityForResult(chooserIntent, REQUEST_CODE_FILE_CHOOSER)
            return true
        }
    }

    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        super.onActivityResult(requestCode, resultCode, data)

        if (requestCode == REQUEST_CODE_FILE_CHOOSER) {
            val results = mutableListOf<Uri>()

            // 拍照结果 — 检查相机临时文件是否真的被写入了数据
            // 如果用户选了相册而非拍照，临时文件为空，不应添加
            cameraPhotoUri?.let { uri ->
                try {
                    val stream = contentResolver.openInputStream(uri)
                    if (stream != null) {
                        val hasData = stream.read() != -1  // 文件非空 = 相机实际拍过照
                        stream.close()
                        if (hasData) {
                            results.add(uri)
                        } else {
                            // 空文件：相机未使用（用户选了相册），清理临时文件
                            try {
                                val file = File(uri.path ?: "")
                                if (file.exists()) file.delete()
                            } catch (_: Exception) {}
                        }
                    }
                } catch (_: Exception) {
                    // 文件不存在或无法读取
                }
            }

            data?.let { intent ->
                intent.data?.let { singleUri ->
                    if (!results.contains(singleUri)) results.add(singleUri)
                }
                intent.clipData?.let { clipData ->
                    for (i in 0 until clipData.itemCount) {
                        val uri = clipData.getItemAt(i).uri
                        if (!results.contains(uri)) results.add(uri)
                    }
                }
            }

            if (results.isNotEmpty()) {
                filePathCallback?.onReceiveValue(results.toTypedArray())
            } else {
                filePathCallback?.onReceiveValue(null)
            }
            filePathCallback = null
            cameraPhotoUri = null
        }
    }

    @Throws(IOException::class)
    private fun createImageFile(): File {
        val timeStamp = SimpleDateFormat("yyyyMMdd_HHmmss", Locale.US).format(Date())
        val dir = externalCacheDir ?: cacheDir
        return File.createTempFile("JPEG_${timeStamp}_", ".jpg", dir)
    }
}
