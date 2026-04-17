import Foundation
import UIKit
import React

// Emits "screenshotDetected" to JS whenever the screen is being captured
// (screenshot, screen recording, AirPlay mirroring).
// Wire-up in AppDelegate: VelvetScreenshotModule.shared.startObserving()

@objc(VelvetScreenshotModule)
class VelvetScreenshotModule: RCTEventEmitter {

  static let shared = VelvetScreenshotModule()

  private var captureObserver: NSObjectProtocol?
  private var hasListeners = false

  // ── RCTEventEmitter ────────────────────────────────────────

  override func supportedEvents() -> [String]! {
    return ["screenshotDetected"]
  }

  override func startObserving() {
    hasListeners = true
    registerCaptureObserver()
  }

  override func stopObserving() {
    hasListeners = false
    removeCaptureObserver()
  }

  // Prevents the module from being instantiated on a background thread
  @objc override static func requiresMainQueueSetup() -> Bool {
    return true
  }

  // ── Capture detection ──────────────────────────────────────

  private func registerCaptureObserver() {
    // Fires when isCaptured changes (screenshot, recording start/stop, AirPlay)
    captureObserver = NotificationCenter.default.addObserver(
      forName: UIScreen.capturedDidChangeNotification,
      object: nil,
      queue: .main
    ) { [weak self] _ in
      self?.handleCaptureChange()
    }

    // Also fire once on registration in case capture is already active
    if UIScreen.main.isCaptured {
      handleCaptureChange()
    }
  }

  private func removeCaptureObserver() {
    if let observer = captureObserver {
      NotificationCenter.default.removeObserver(observer)
      captureObserver = nil
    }
  }

  private func handleCaptureChange() {
    guard hasListeners else { return }
    let isCaptured = UIScreen.main.isCaptured
    sendEvent(
      withName: "screenshotDetected",
      body: ["isCaptured": isCaptured]
    )
  }
}
