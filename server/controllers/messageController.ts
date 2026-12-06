import { Response } from 'express';
import { AuthRequest } from '../middleware/auth';
import Conversation from '../models/Conversation';
import Message from '../models/Message';
import { canAccessConversation, isObjectId, validText } from '../config/security.mjs';

export const getConversations = async (req: AuthRequest, res: Response) => {
  try {
    const conversations = await Conversation.find({
      participants: req.userId,
      isActive: true
    })
      .populate('participants', 'name profileImage trustLevel trustBadges isOnline lastSeen')
      .sort({ lastMessageAt: -1 });

    res.json(conversations);
  } catch (error: any) {
    res.status(500).json({ message: 'Request failed' });
  }
};

export const getMessages = async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    if (!isObjectId(id)) return res.status(400).json({ message: 'Invalid conversation' });
    const page = Number(req.query.page ?? 1);
    if (!Number.isInteger(page) || page < 1 || page > 1000) return res.status(400).json({ message: 'Invalid page' });
    const limit = 50;

    const conv = await Conversation.findById(id);
    if (!canAccessConversation(conv, req.userId)) {
      return res.status(403).json({ message: 'Not a participant' });
    }

    const messages = await Message.find({ conversationId: id, isDeleted: false })
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .populate('senderId', 'name profileImage');

    res.json(messages.reverse());
  } catch (error: any) {
    res.status(500).json({ message: 'Request failed' });
  }
};

export const sendMessage = async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const { content, type = 'text' } = req.body;

    if (!isObjectId(id) || !validText(content) || type !== 'text') return res.status(400).json({ message: 'Invalid message' });

    const conv = await Conversation.findById(id);
    if (!canAccessConversation(conv, req.userId)) {
      return res.status(403).json({ message: 'Not a participant' });
    }

    const message = await Message.create({
      conversationId: id,
      senderId: req.userId,
      content: content.trim(),
      type
    });

    await Conversation.findByIdAndUpdate(id, {
      lastMessage: content.trim(),
      lastMessageAt: new Date()
    });

    res.status(201).json(message);
  } catch (error: any) {
    res.status(500).json({ message: 'Request failed' });
  }
};
