import AVFoundation
import Foundation
import Speech

@available(macOS 26.0, *)
func spanishLocale() async -> Locale? {
    let installed = await SpeechTranscriber.installedLocales
    let spanish = installed.filter { $0.language.languageCode?.identifier == "es" }
    return spanish.first { $0.region?.identifier == "MX" } ?? spanish.first
}

@available(macOS 26.0, *)
func transcribe(_ url: URL, locale: Locale) async throws {
    let module = SpeechTranscriber(locale: locale, preset: .transcription)
    let audio = try AVAudioFile(forReading: url)
    let analyzer = SpeechAnalyzer(modules: [module])
    let collecting = Task {
        var fragments = [String]()
        for try await result in module.results {
            if result.isFinal { fragments.append(String(result.text.characters)) }
        }
        return fragments.joined(separator: " ")
    }
    try await analyzer.start(inputAudioFile: audio, finishAfterFile: true)
    let text = try await collecting.value
    FileHandle.standardOutput.write(Data(text.utf8))
}

if #available(macOS 26.0, *), let argument = CommandLine.arguments.dropFirst().first {
    if let locale = await spanishLocale() {
        if argument == "--status" {
            print("available")
        } else {
            do { try await transcribe(URL(filePath: argument), locale: locale) }
            catch { exit(1) }
        }
    } else if argument == "--status" { print("unavailable") }
    else { exit(2) }
} else { exit(2) }
