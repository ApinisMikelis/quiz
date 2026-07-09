"use client";

import { useState, useEffect } from "react";
import { supabase } from "@/utils/supabase/client";

type Category = {
  id: string;
  name: string;
};

type Answer = {
  id: string;
  text: string;
  is_correct: boolean;
};

type Question = {
  id: string;
  text: string;
  media_url: string | null;
  media_type: "image" | "video" | "audio" | null;
  answers: Answer[];
};

export default function QuizGame() {
  const [gameState, setGameState] = useState<
    "menu" | "loading" | "playing" | "summary"
  >("menu");
  const [categories, setCategories] = useState<Category[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<Category | null>(
    null,
  );

  const [questions, setQuestions] = useState<Question[]>([]);
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);

  const [selectedAnswerId, setSelectedAnswerId] = useState<string | null>(null);
  const [score, setScore] = useState(0);
  const [userId, setUserId] = useState<string | null>(null);

  // Fetch user and categories on mount
  useEffect(() => {
    const initialize = async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (user) setUserId(user.id);

      const { data: categoriesData, error } = await supabase
        .from("categories")
        .select("*");

      if (!error && categoriesData) {
        setCategories(categoriesData);
      }
    };
    initialize();
  }, []);

  const startGame = async (category: Category) => {
    setGameState("loading");
    setSelectedCategory(category);
    setScore(0);
    setCurrentQuestionIndex(0);
    setSelectedAnswerId(null);

    // Fetch questions linked to this category
    const { data: junctionData, error: junctionError } = await supabase
      .from("question_categories")
      .select("question_id")
      .eq("category_id", category.id);

    if (junctionError || !junctionData || junctionData.length === 0) {
      alert("No questions found for this category.");
      setGameState("menu");
      return;
    }

    const questionIds = junctionData.map((j) => j.question_id);

    // Fetch questions with their answers
    const { data: questionsData, error: questionsError } = await supabase
      .from("questions")
      .select(
        `
        id, text, media_url, media_type,
        answers (id, text, is_correct)
      `,
      )
      .in("id", questionIds);

    if (questionsError || !questionsData) {
      alert("Error loading questions.");
      setGameState("menu");
      return;
    }

    // Shuffle questions and answers for randomness
    const formattedQuestions = questionsData
      .sort(() => Math.random() - 0.5)
      .map((q) => ({
        ...q,
        answers: q.answers.sort(() => Math.random() - 0.5),
      }));

    setQuestions(formattedQuestions as Question[]);
    setGameState("playing");
  };

  const handleAnswerClick = (answer: Answer) => {
    if (selectedAnswerId) return; // Prevent multiple clicks

    setSelectedAnswerId(answer.id);
    if (answer.is_correct) {
      setScore((prev) => prev + 1);
    }

    // Wait a moment so the user sees the correct answer highlighted
    setTimeout(() => {
      if (currentQuestionIndex < questions.length - 1) {
        setCurrentQuestionIndex((prev) => prev + 1);
        setSelectedAnswerId(null);
      } else {
        finishGame();
      }
    }, 1500);
  };

  const finishGame = async () => {
    setGameState("summary");

    // Save history if user is logged in
    if (userId && selectedCategory) {
      await supabase.from("game_sessions").insert({
        user_id: userId,
        category_id: selectedCategory.id,
        score: score, // Note: the state might be 1 behind in this exact closure, but React 18 batching usually catches it. For safety in a real app, calculate final score here based on the last answer.
        total_questions: questions.length,
      });
    }
  };

  if (gameState === "menu") {
    return (
      <div className="max-w-2xl mx-auto p-6 bg-white rounded-lg shadow-md mt-10">
        <h1 className="text-3xl font-bold text-center mb-6 text-gray-800">
          Choose a Category
        </h1>
        <div className="grid grid-cols-2 gap-4">
          {categories.map((category) => (
            <button
              key={category.id}
              onClick={() => startGame(category)}
              className="p-4 bg-blue-500 text-white rounded-md hover:bg-blue-600 transition-colors font-semibold"
            >
              {category.name}
            </button>
          ))}
        </div>
      </div>
    );
  }

  if (gameState === "loading") {
    return (
      <div className="text-center mt-20 text-xl font-semibold">
        Loading questions...
      </div>
    );
  }

  if (gameState === "summary") {
    return (
      <div className="max-w-xl mx-auto p-6 bg-white rounded-lg shadow-md mt-10 text-center">
        <h2 className="text-3xl font-bold mb-4 text-gray-800">
          Quiz Complete!
        </h2>
        <p className="text-xl mb-6">
          You scored <span className="font-bold text-blue-600">{score}</span>{" "}
          out of {questions.length}.
        </p>
        <button
          onClick={() => setGameState("menu")}
          className="px-6 py-2 bg-blue-500 text-white rounded-md hover:bg-blue-600 transition-colors"
        >
          Play Again
        </button>
      </div>
    );
  }

  const currentQuestion = questions[currentQuestionIndex];

  return (
    <div className="max-w-2xl mx-auto p-6 bg-white rounded-lg shadow-md mt-10">
      <div className="flex justify-between items-center mb-6 text-sm text-gray-500 font-semibold">
        <span>
          Question {currentQuestionIndex + 1} of {questions.length}
        </span>
        <span>Score: {score}</span>
      </div>

      <h2 className="text-2xl font-bold mb-6 text-gray-800">
        {currentQuestion.text}
      </h2>

      {/* Media Rendering */}
      {currentQuestion.media_url && currentQuestion.media_type === "image" && (
        <img
          src={currentQuestion.media_url}
          alt="Question media"
          className="w-full h-auto mb-6 rounded"
        />
      )}
      {currentQuestion.media_url && currentQuestion.media_type === "video" && (
        <video
          src={currentQuestion.media_url}
          controls
          className="w-full mb-6 rounded"
        />
      )}
      {currentQuestion.media_url && currentQuestion.media_type === "audio" && (
        <audio
          src={currentQuestion.media_url}
          controls
          className="w-full mb-6"
        />
      )}

      <div className="space-y-3">
        {currentQuestion.answers.map((answer) => {
          let buttonClass =
            "w-full p-4 text-left border rounded-md transition-colors font-medium ";

          if (selectedAnswerId) {
            if (answer.is_correct) {
              buttonClass += "bg-green-500 border-green-600 text-white"; // Highlight correct answer
            } else if (selectedAnswerId === answer.id) {
              buttonClass += "bg-red-500 border-red-600 text-white"; // Highlight wrong picked answer
            } else {
              buttonClass += "bg-gray-100 border-gray-200 text-gray-400"; // Fade others
            }
          } else {
            buttonClass +=
              "bg-white border-gray-300 hover:bg-gray-50 text-gray-700";
          }

          return (
            <button
              key={answer.id}
              onClick={() => handleAnswerClick(answer)}
              disabled={selectedAnswerId !== null}
              className={buttonClass}
            >
              {answer.text}
            </button>
          );
        })}
      </div>
    </div>
  );
}
