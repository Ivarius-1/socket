import express, { Application, Request, Response } from 'express';
import http, { Server } from 'http';
import { Server as IOServer } from 'socket.io';
import cors from 'cors';
import { PrismaClient } from '@prisma/client';

export class Pool {
    static conn = new PrismaClient();
}

class SocketServer {
    private app: Application;
    private httpServer: Server;
    private io: IOServer;
    private readonly port: number = 3000;

    constructor(port?: number) {
        this.port = port || Number(process.env.PORT) || 3000;
        this.app = express();
        this.httpServer = http.createServer(this.app);
        this.io = new IOServer(this.httpServer, {
            cors: {
                origin: '*',
                methods: ['GET', 'POST'],
            },
        });
        this.app.use(cors());
        this.app.use(express.json());
        this.configureRoutes();
        this.configureSocketEvents();
    }

    private configureRoutes() {
        this.app.get('/', (req, res) => res.send('Hello'));
    }

    private configureSocketEvents() {
        this.io.on('connection', (socket) => {
            console.log('Подключён:', socket.id);
            socket.emit('message', 'hello');

            socket.on('user_created', async (userName: string) => {
              console.log('Получено user_created:', userName);
              try {

                let user = await Pool.conn.user.findUnique({ where: { name: userName } });

                if (!user) {
                  user = await Pool.conn.user.create({
                      data: { name: userName, online: true }
                  })
                } else {
                    user = await Pool.conn.user.update({
                      where: { name: userName },
                      data: { online: true }
                  }) 
              };
              this.io.emit('new_user', {
                  message: `Новый пользователь создан: ${userName}`,
                  timestamp: new Date(),
              });
            } catch (error) {
              console.error('Ошибка при обработке user_created:', error);
            }
          });

          socket.on("logout", async (userId: string) => {
            const user = await Pool.conn.user.update({
                where: { name: userId },
                data: { online: false }
            });
            console.log(`Пользователь ${userId} Вышел`);
            this.io.emit("user_update", user); 
        });

            socket.on('disconnect', async (userName: string) => {
                console.log('Отключён:', socket.id);
            });
        });
    }

    public start() {
        this.httpServer.listen(this.port, () =>
            console.log(`Слушает порт: ${this.port}`)
        );
    }
}

new SocketServer(3000).start();