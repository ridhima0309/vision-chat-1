const express = require('express');
const multer = require('multer');
const ffmpeg = require('fluent-ffmpeg');
const { Ollama } = require('ollama');
const fs = require('fs');
const path = require('path');

const app = express();
const port = 3000;

// --- Middleware Setup ---
app.use(express.static('public')); // Serve static files from the 'public' directory
app.use(express.json());

// --- File Upload Setup ---
const upload = multer({ dest: 'uploads/' });

// --- Ollama Setup ---
const ollama = new Ollama({ host: 'http://localhost:11434' });

// --- In-memory conversation history ---
let conversationHistory = [];

/**
 * @description Extracts frames from a video file.
 * @param {string} videoPath - The path to the video file.
 * @param {string} outputDir - The directory to save the extracted frames.
 * @returns {Promise<string[]>} A promise that resolves with an array of frame paths.
 */
function extractFrames(videoPath, outputDir) {
    return new Promise((resolve, reject) => {
        if (!fs.existsSync(outputDir)) {
            fs.mkdirSync(outputDir, { recursive: true });
        }

        ffmpeg(videoPath)
            .on('end', () => {
                const frames = fs.readdirSync(outputDir).map(file => path.join(outputDir, file));
                resolve(frames);
            })
            .on('error', (err) => {
                console.error('Error extracting frames:', err);
                reject(err);
            })
            .save(path.join(outputDir, 'frame-%03d.png'));
    });
}

/**
 * @description Analyzes video frames with the LLaVA model.
 * @param {string[]} framePaths - An array of paths to the video frames.
 * @returns {Promise<string>} A promise that resolves with the AI-generated summary.
 */
async function analyzeVideo(framePaths) {
    console.log('Analyzing frames with LLaVA...');
    let fullSummary = '';

    const initialPrompt = `
        You are a video analysis expert. I will provide you with a series of frames from a video.
        Your task is to identify the key events in these frames and provide a summary.
        For the given traffic scene, please identify vehicle movements, pedestrian crossings, and traffic light changes.
        Highlight any potential traffic violations you observe.
    `;

    conversationHistory.push({ role: 'user', content: initialPrompt });

    for (const framePath of framePaths) {
        const image = fs.readFileSync(framePath).toString('base64');
        const response = await ollama.generate({
            model: 'llava',
            prompt: `This is a frame from a video. Describe the events in this frame.`,
            images: [image],
            stream: false
        });
        fullSummary += response.response + ' ';
    }

    conversationHistory.push({ role: 'assistant', content: fullSummary });
    return fullSummary;
}

// --- API Endpoints ---

/**
 * @route POST /upload
 * @description Handles video upload, extracts frames, and returns an initial analysis.
 */
app.post('/upload', upload.single('video'), async (req, res) => {
    if (!req.file) {
        return res.status(400).send('No video file uploaded.');
    }

    const videoPath = req.file.path;
    const framesDir = path.join('uploads', 'frames', req.file.filename);

    try {
        const framePaths = await extractFrames(videoPath, framesDir);
        const summary = await analyzeVideo(framePaths.slice(0, 10)); // Analyze first 10 frames for a quick summary
        res.json({ summary });
    } catch (error) {
        console.error('Error processing video:', error);
        res.status(500).send('Error processing video.');
    } finally {
        // Clean up uploaded files and frames
        fs.unlinkSync(videoPath);
        fs.rmdirSync(framesDir, { recursive: true });
    }
});

/**
 * @route POST /chat
 * @description Handles follow-up questions from the user.
 */
app.post('/chat', async (req, res) => {
    const { message } = req.body;

    if (!message) {
        return res.status(400).send('No message provided.');
    }

    conversationHistory.push({ role: 'user', content: message });

    const response = await ollama.chat({
        model: 'llava',
        messages: conversationHistory
    });

    const reply = response.message.content;
    conversationHistory.push({ role: 'assistant', content: reply });

    res.json({ reply });
});
// --- Start the server ---
app.listen(port, '0.0.0.0', () => {
    console.log(`Server is running at http://0.0.0.0:${port}`);
});

// --- Start the server ---
app.listen(port, () => {
    console.log(`Server is running at http://localhost:${port}`);
});
