import express from express

const app = express();

//routes router

//middlewares
app.use(express.static('public'));



app.get('/health', (req, res) => {
    res.status(200).json({ status: 'OK' });
});

app.listen(process.env.PORT || 3000, () => {
    console.log(`Server is running on http://localhost:${PORT}`);
});