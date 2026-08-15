import express from 'express';
import cors from 'cors';
import mongoose from 'mongoose';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import cookieParser from 'cookie-parser';
import dotenv from 'dotenv';

import { Skill } from './model/Skill';
import { Project } from './model/Project';
import { User } from './model/User';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;
const MONGOURI = process.env.MONGOURI || '';
const JWT_SECRET = process.env.JWT_SECRET!;

app.use(cors({
  origin: process.env.FRONTEND_URL || 'http://localhost:3000',
  credentials: true, 
}));
app.use(express.json());
app.use(cookieParser());



mongoose.connect(MONGOURI)
    .then(() => {
        console.log('Connected to MongoDB');
    })
    .catch((error) => {
        console.error('Error connecting to MongoDB:', error);
    });

const requireAdmin = (req: any, res: any, next: any) => {
  const token = req.cookies.admin_token;

  if (!token) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  try {
    jwt.verify(token, JWT_SECRET);
    next();
  } catch {
    return res.status(401).json({ error: 'Unauthorized' });
  }
};

app.get('/', (req, res) => {
  res.send('Hello, Portfolio');
});

app.get('/api/skills',  async (req, res) => {
    try { 
        const skills = await Skill.find();
        res.json(skills);
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Internal server error' });
    }
})

app.post('/api/skills', requireAdmin, async (req, res) => {
    try {
        const newSkill = new Skill(req.body);
        const savedSkill = await newSkill.save();
        res.json(savedSkill);
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Internal server error' });
    }
})

app.delete('/api/skills/:id', requireAdmin,  async (req, res) => {
    try {
        const deletedSkill = await Skill.findByIdAndDelete(req.params.id);
        if (!deletedSkill) {
            return res.status(404).json({ error: 'Skill not found' });
        }
        res.json(deletedSkill);
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Internal server error' });
    }
})

app.put('/api/skills/:id', requireAdmin, async (req, res) => {
    try {
        const updatedSkill = await Skill.findByIdAndUpdate(req.params.id, req.body, { new: true });
        if (!updatedSkill) {
            return res.status(404).json({ error: 'Skill not found' });
        }
        res.json(updatedSkill);
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Internal server error' });
    }
})
app.get('/api/projects', async (req, res) => {
    try {
        const projects = await Project.find();
        res.json(projects);
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Internal server error' });
    }
})
app.post('/api/projects', requireAdmin, async (req, res) => {
    try {
        const newProject = new Project(req.body);
        const savedProject = await newProject.save();
        res.json(savedProject);
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Internal server error' });
    }
})
 
app.delete('/api/projects/:id', requireAdmin, async (req, res) => {
    try {
        const deletedProject = await Project.findByIdAndDelete(req.params.id);
        if (!deletedProject) {
            return res.status(404).json({ error: 'Project not found' });
        }
        res.json(deletedProject);
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Internal server error' });
    }
})
app.put('/api/projects/:id', requireAdmin,  async (req, res) => {
    try{
        const updatedProject = await Project.findByIdAndUpdate(req.params.id, req.body, { new: true });
        if (!updatedProject) {
            return res.status(404).json({ error: 'Project not found' });
        }
        res.json(updatedProject);
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Internal server error' });
    }
})


let cachedRepos: unknown[] | null = null;
let cachedAt = 0;
const CACHE_TTL_MS = 60 * 60 * 1000; 
 
app.get('/api/github-repos', async (req, res) => {
    try {
        const isCacheFresh = cachedRepos && Date.now() - cachedAt < CACHE_TTL_MS;
        if (isCacheFresh) {
            return res.json(cachedRepos);
        }
 
        const username = process.env.GITHUB_USERNAME;
        const token = process.env.GITHUB_TOKEN;
 
        const githubResponse = await fetch(
            `https://api.github.com/users/${username}/repos?sort=updated&per_page=100`,
            {
                headers: {
                    Authorization: `Bearer ${token}`,
                    Accept: 'application/vnd.github+json',
                },
            }
        );
 
        if (!githubResponse.ok) {
            throw new Error(`GitHub API ${githubResponse.status}`);
        }
 
        const repos = (await githubResponse.json()) as { fork: boolean }[];
        const ownRepos = repos.filter((repo) => !repo.fork);
 
        cachedRepos = ownRepos;
        cachedAt = Date.now();
 
        res.json(ownRepos);
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Cant get repo from GitHub' });
    }
});

app.post('/api/auth/login', async (req, res) => {
  try {
    const { username, password } = req.body;

    if (!username || !password) {
      return res.status(400).json({ error: 'Missing username or password' });
    }

    const user = await User.findOne({ username });

    if (!user) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    const idValid = await bcrypt.compare(password, user.passwordHash);

    if (!idValid) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }
    
    const token = jwt.sign(
        {
            userOd: user._id, username: user.username
        },
        JWT_SECRET,
        { expiresIn: '7d' }
    );

    res.cookie('admin_token', token, {
        httpOnly: true,
        sameSite: 'lax',
        secure: false,
        path: '/',
        maxAge: 7 * 24 * 60 * 60 * 1000
    });

    res.json({ success: true });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Internal server error' });
  }
});


app.post('/api/auth/logout', (req, res) => {
  res.clearCookie('admin_token', { path: '/' });
  res.json({ success: true });
});

app.get('/api/auth/me', (req, res) => {
  const token = req.cookies.admin_token;

  if (!token) return res.status(401).json({ error: 'Unauthorized' });

  try {
    const payload = jwt.verify(token, JWT_SECRET);
    res.json({ ok: true, user: payload });
  } catch {
    res.status(401).json({ error: 'Unauthorized' });
  }
})
app.listen(PORT, () => {
  console.log(`Server is running on port ${PORT}`);
});