import React, { useState, KeyboardEvent, useRef, useEffect } from 'react';

interface QuestionInputProps {
  onSend: (question: string) => void;
}

const QuestionInput: React.FC<QuestionInputProps> = ({ onSend }) => {
  const [question, setQuestion] = useState('');
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
      textareaRef.current.style.height = `${Math.min(textareaRef.current.scrollHeight, 120)}px`;
    }
  }, [question]);

  const handleSend = () => {
    if (question.trim()) {
      onSend(question.trim());
      setQuestion('');
    }
  };

  const handleKeyPress = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  return (
    <div className="input-wrapper-new">
      <div className="input-avatar">
        <i className="ri-user-3-fill"></i>
      </div>
      <textarea
        ref={textareaRef}
        value={question}
        onChange={(e) => setQuestion(e.target.value)}
        onKeyPress={handleKeyPress}
        placeholder="Type your message here..."
        className="input-field-new"
        rows={1}
      />
      <button 
        className="input-attach-btn"
        title="Attach file"
        aria-label="Attach file"
      >
        <i className="ri-attachment-2"></i>
      </button>
      <button 
        onClick={handleSend}
        disabled={!question.trim()}
        className="send-button-new"
        title="Send message"
      >
        Send
      </button>
    </div>
  );
};

export default QuestionInput;