document.addEventListener('DOMContentLoaded', () => {
    const videoUpload = document.getElementById('video-upload');
    const uploadBtn = document.getElementById('upload-btn');
    const loader = document.getElementById('loader');
    const chatContainer = document.getElementById('chat-container');
    const chatBox = document.getElementById('chat-box');
    const chatInput = document.getElementById('chat-input');
    const sendBtn = document.getElementById('send-btn');

    uploadBtn.addEventListener('click', async () => {
        const file = videoUpload.files[0];
        if (!file) {
            alert('Please select a video file.');
            return;
        }

        loader.classList.remove('hidden');
        chatContainer.classList.add('hidden');
        chatBox.innerHTML = '';

        const formData = new FormData();
        formData.append('video', file);

        try {
            const response = await fetch('/upload', {
                method: 'POST',
                body: formData
            });

            if (!response.ok) {
                throw new Error('Upload failed');
            }

            const data = await response.json();
            appendMessage(data.summary, 'assistant');
            chatContainer.classList.remove('hidden');
        } catch (error) {
            console.error('Error:', error);
            alert('An error occurred during video analysis.');
        } finally {
            loader.classList.add('hidden');
        }
    });

    sendBtn.addEventListener('click', async () => {
        const message = chatInput.value.trim();
        if (!message) return;

        appendMessage(message, 'user');
        chatInput.value = '';

        try {
            const response = await fetch('/chat', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ message })
            });

            if (!response.ok) {
                throw new Error('Chat failed');
            }

            const data = await response.json();
            appendMessage(data.reply, 'assistant');
        } catch (error) {
            console.error('Error:', error);
            alert('An error occurred while chatting.');
        }
    });

    function appendMessage(text, sender) {
        const messageElement = document.createElement('div');
        messageElement.classList.add(sender === 'user' ? 'user-message' : 'assistant-message');
        messageElement.textContent = text;
        chatBox.appendChild(messageElement);
        chatBox.scrollTop = chatBox.scrollHeight;
    }
});