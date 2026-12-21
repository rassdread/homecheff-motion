import AppKit
import Foundation
import Vision

struct Box: Codable {
  var x: Double
  var y: Double
  var width: Double
  var height: Double
  var confidence: Double
}

struct Observation: Codable {
  var path: String
  var width: Int
  var height: Int
  var ocr: [String]
  var faces: [Box]
  var humans: [Box]
  var hands: [Box]
  var featurePrint: [Float]?
  var error: String?
}

func loadImage(_ path: String) -> CGImage? {
  guard let image = NSImage(contentsOfFile: path) else { return nil }
  var rect = CGRect(origin: .zero, size: image.size)
  return image.cgImage(forProposedRect: &rect, context: nil, hints: nil)
}

func box(_ rect: CGRect, confidence: Float) -> Box {
  Box(
    x: Double(rect.origin.x),
    y: Double(rect.origin.y),
    width: Double(rect.size.width),
    height: Double(rect.size.height),
    confidence: Double(confidence)
  )
}

func observe(path: String) -> Observation {
  guard let cgImage = loadImage(path) else {
    return Observation(path: path, width: 0, height: 0, ocr: [], faces: [], humans: [], hands: [], featurePrint: nil, error: "UNREADABLE")
  }
  let handler = VNImageRequestHandler(cgImage: cgImage, options: [:])
  let textRequest = VNRecognizeTextRequest()
  textRequest.recognitionLevel = .accurate
  textRequest.usesLanguageCorrection = false
  let faceRequest = VNDetectFaceRectanglesRequest()
  let humanRequest = VNDetectHumanRectanglesRequest()
  humanRequest.upperBodyOnly = false
  let handRequest = VNDetectHumanHandPoseRequest()
  handRequest.maximumHandCount = 6
  let printRequest = VNGenerateImageFeaturePrintRequest()
  do {
    try handler.perform([textRequest, faceRequest, humanRequest, handRequest, printRequest])
  } catch {
    return Observation(path: path, width: cgImage.width, height: cgImage.height, ocr: [], faces: [], humans: [], hands: [], featurePrint: nil, error: error.localizedDescription)
  }
  let ocr = (textRequest.results ?? []).compactMap { $0.topCandidates(1).first?.string }
  let faces = (faceRequest.results ?? []).map { box($0.boundingBox, confidence: $0.confidence) }
  let humans = (humanRequest.results ?? []).map { box($0.boundingBox, confidence: $0.confidence) }
  let hands = (handRequest.results ?? []).compactMap { observation -> Box? in
    guard let points = try? observation.recognizedPoints(.all) else { return nil }
    let visible = points.values.filter { $0.confidence > 0.3 }
    guard visible.count >= 4 else { return nil }
    let xs = visible.map { Double($0.location.x) }
    let ys = visible.map { Double($0.location.y) }
    guard let minX = xs.min(), let maxX = xs.max(), let minY = ys.min(), let maxY = ys.max() else { return nil }
    return Box(x: minX, y: minY, width: max(0.01, maxX - minX), height: max(0.01, maxY - minY), confidence: Double(visible.map(\.confidence).reduce(0, +) / Float(visible.count)))
  }
  var feature: [Float]? = nil
  if let print = printRequest.results?.first as? VNFeaturePrintObservation {
    let data = print.data
    feature = data.withUnsafeBytes { raw in
      Array(raw.bindMemory(to: Float.self))
    }
  }
  return Observation(path: path, width: cgImage.width, height: cgImage.height, ocr: ocr, faces: faces, humans: humans, hands: hands, featurePrint: feature, error: nil)
}

let paths = Array(CommandLine.arguments.dropFirst())
let encoder = JSONEncoder()
encoder.outputFormatting = [.sortedKeys]
let payload = paths.map(observe)
if let data = try? encoder.encode(payload), let text = String(data: data, encoding: .utf8) {
  print(text)
} else {
  fputs("ENCODE_FAILED\n", stderr)
  exit(1)
}
