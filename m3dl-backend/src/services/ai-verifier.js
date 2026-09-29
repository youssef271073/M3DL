const analyzePaymentScreenshot = async (imageUrl, expectedAmount) => {
  try {
    await new Promise(resolve => setTimeout(resolve, 1500));
    
    const aiConfidence = 'MEDIUM_CONFIDENCE';
    
    return {
      success: true,
      aiConfidence,
      extractedAmount: expectedAmount,
      rawText: 'SIMULATED_OCR_TEXT_FOUND_AMOUNT_' + expectedAmount
    };
  } catch (error) {
    console.error('AI Verifier Error:', error);
    return { success: false, aiConfidence: 'LOW_CONFIDENCE', error: error.message };
  }
};

module.exports = { analyzePaymentScreenshot };
