export function tryStartRecognition(recognition) {
  try {
    recognition.start()
    return null
  } catch (error) {
    return error
  }
}
