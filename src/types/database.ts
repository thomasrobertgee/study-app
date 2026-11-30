export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type DoctrineCategory =
  | "OMS"
  | "SEMP"
  | "HAZMAT"
  | "Fact Sheet"
  | "Field Emergency Response Guide"
  | "SOP"
  | "Other";

export type QuestionType = "mcq" | "fill_gap" | "short_answer";

export type QuestionStatus =
  | "verified"
  | "outdated"
  | "unverified"
  | "duplicate_review"
  | "archived";

export type ConfidenceLevel = "confident" | "guessed" | "unsure" | "researched";

export type FeedbackType = "bug" | "question_issue" | "feature_request" | "other";

export type FactCheckCitation = {
  chunk_id: string;
  doc_id: string;
  doc_title: string;
  doc_category: string;
  page_number: number;
  excerpt: string;
  similarity: number;
};

export type SuggestedRewrite = {
  prompt: string;
  options: string[] | null;
  model_answer: string;
  max_marks: number;
  source_reference: string;
};

export type DoctrineDoc = {
  id: string;
  title: string;
  category: string;
  file_path: string;
  uploaded_at: string;
};

export type DoctrineChunk = {
  id: string;
  doc_id: string;
  page_number: number;
  content: string;
  embedding: string;
};

export type Question = {
  id: string;
  type: QuestionType;
  prompt: string;
  options: Json | null;
  model_answer: string;
  max_marks: number;
  source_doc_id: string | null;
  source_reference: string;
  status: QuestionStatus;
  fact_check_notes: string;
  suggested_rewrite: Json | null;
  duplicate_of_id: string | null;
  duplicate_similarity: number | null;
  fact_check_citations: Json;
  embedding: string | null;
  fsrs_state: Json;
  due_date: string;
  lapse_count: number;
  exam_probability: number | null;
  is_trending: boolean;
  probability_topic: string | null;
  created_at: string;
  updated_at: string;
};

export type UserQuestionProgress = {
  id: string;
  user_id: string;
  question_id: string;
  fsrs_state: Json;
  due_date: string;
  lapse_count: number;
  created_at: string;
  updated_at: string;
};

export type StudyAttempt = {
  id: string;
  user_id: string | null;
  question_id: string;
  user_answer: string;
  score_awarded: number;
  max_marks: number;
  confidence: ConfidenceLevel;
  ai_feedback: string;
  blind_spot_tags: string[];
  created_at: string;
};

export type Feedback = {
  id: string;
  user_id: string;
  user_email: string;
  type: FeedbackType;
  question_id: string | null;
  message: string;
  created_at: string;
};

export type MatchDoctrineChunkRow = {
  id: string;
  doc_id: string;
  doc_title: string;
  doc_category: string;
  page_number: number;
  content: string;
  similarity: number;
};

export type MatchQuestionRow = {
  id: string;
  type: QuestionType;
  prompt: string;
  options: Json | null;
  model_answer: string;
  max_marks: number;
  source_reference: string;
  status: QuestionStatus;
  similarity: number;
};

export type Database = {
  public: {
    Tables: {
      doctrine_docs: {
        Row: DoctrineDoc;
        Insert: {
          id?: string;
          title: string;
          category: string;
          file_path: string;
          uploaded_at?: string;
        };
        Update: {
          id?: string;
          title?: string;
          category?: string;
          file_path?: string;
          uploaded_at?: string;
        };
        Relationships: [];
      };
      doctrine_chunks: {
        Row: DoctrineChunk;
        Insert: {
          id?: string;
          doc_id: string;
          page_number: number;
          content: string;
          embedding: string;
        };
        Update: {
          id?: string;
          doc_id?: string;
          page_number?: number;
          content?: string;
          embedding?: string;
        };
        Relationships: [
          {
            foreignKeyName: "doctrine_chunks_doc_id_fkey";
            columns: ["doc_id"];
            isOneToOne: false;
            referencedRelation: "doctrine_docs";
            referencedColumns: ["id"];
          },
        ];
      };
      questions: {
        Row: Question;
        Insert: {
          id?: string;
          type: QuestionType;
          prompt: string;
          options?: Json | null;
          model_answer: string;
          max_marks?: number;
          source_doc_id?: string | null;
          source_reference?: string;
          status?: QuestionStatus;
          fact_check_notes?: string;
          suggested_rewrite?: Json | null;
          duplicate_of_id?: string | null;
          duplicate_similarity?: number | null;
          fact_check_citations?: Json;
          embedding?: string | null;
          fsrs_state?: Json;
          due_date?: string;
          lapse_count?: number;
          exam_probability?: number | null;
          is_trending?: boolean;
          probability_topic?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          type?: QuestionType;
          prompt?: string;
          options?: Json | null;
          model_answer?: string;
          max_marks?: number;
          source_doc_id?: string | null;
          source_reference?: string;
          status?: QuestionStatus;
          fact_check_notes?: string;
          suggested_rewrite?: Json | null;
          duplicate_of_id?: string | null;
          duplicate_similarity?: number | null;
          fact_check_citations?: Json;
          embedding?: string | null;
          fsrs_state?: Json;
          due_date?: string;
          lapse_count?: number;
          exam_probability?: number | null;
          is_trending?: boolean;
          probability_topic?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "questions_source_doc_id_fkey";
            columns: ["source_doc_id"];
            isOneToOne: false;
            referencedRelation: "doctrine_docs";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "questions_duplicate_of_id_fkey";
            columns: ["duplicate_of_id"];
            isOneToOne: false;
            referencedRelation: "questions";
            referencedColumns: ["id"];
          },
        ];
      };
      user_question_progress: {
        Row: UserQuestionProgress;
        Insert: {
          id?: string;
          user_id: string;
          question_id: string;
          fsrs_state?: Json;
          due_date?: string;
          lapse_count?: number;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          question_id?: string;
          fsrs_state?: Json;
          due_date?: string;
          lapse_count?: number;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "user_question_progress_question_id_fkey";
            columns: ["question_id"];
            isOneToOne: false;
            referencedRelation: "questions";
            referencedColumns: ["id"];
          },
        ];
      };
      study_attempts: {
        Row: StudyAttempt;
        Insert: {
          id?: string;
          user_id?: string | null;
          question_id: string;
          user_answer: string;
          score_awarded: number;
          max_marks: number;
          confidence: ConfidenceLevel;
          ai_feedback?: string;
          blind_spot_tags?: string[];
          created_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string | null;
          question_id?: string;
          user_answer?: string;
          score_awarded?: number;
          max_marks?: number;
          confidence?: ConfidenceLevel;
          ai_feedback?: string;
          blind_spot_tags?: string[];
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "study_attempts_question_id_fkey";
            columns: ["question_id"];
            isOneToOne: false;
            referencedRelation: "questions";
            referencedColumns: ["id"];
          },
        ];
      };
      feedback: {
        Row: Feedback;
        Insert: {
          id?: string;
          user_id: string;
          user_email: string;
          type: FeedbackType;
          question_id?: string | null;
          message: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          user_email?: string;
          type?: FeedbackType;
          question_id?: string | null;
          message?: string;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "feedback_question_id_fkey";
            columns: ["question_id"];
            isOneToOne: false;
            referencedRelation: "questions";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: Record<never, never>;
    Functions: {
      match_doctrine_chunks: {
        Args: {
          query_embedding: string;
          match_threshold?: number;
          match_count?: number;
          filter_category?: string | null;
        };
        Returns: MatchDoctrineChunkRow[];
      };
      match_questions: {
        Args: {
          query_embedding: string;
          match_threshold?: number;
          match_count?: number;
          exclude_statuses?: string[];
        };
        Returns: MatchQuestionRow[];
      };
    };
    Enums: Record<never, never>;
    CompositeTypes: Record<never, never>;
  };
};
