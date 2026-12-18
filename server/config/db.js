import mongoose from "mongoose";

const connectionCache = globalThis.investradeMongoConnectionCache || {
    promise: null
};

globalThis.investradeMongoConnectionCache = connectionCache;

const connectDB = async () => {
    if (mongoose.connection.readyState === 1) {
        return mongoose.connection;
    }

    if (!connectionCache.promise) {
        mongoose.set('strictQuery', true);

        connectionCache.promise = mongoose.connect(process.env.MONGODB_URI, {
            dbName: "Investrade",
            maxPoolSize: 10,
            minPoolSize: 0,
            serverSelectionTimeoutMS: 10000
        }).then((db) => {
            console.log("Database connected successfully to Atlas");
            return db;
        }).catch((error) => {
            console.error("MongoDB Connection Error:", error.message);
            throw error;
        }).finally(() => {
            connectionCache.promise = null;
        });
    }

    const db = await connectionCache.promise;
    return db.connection;
};

export default connectDB;